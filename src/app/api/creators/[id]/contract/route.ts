import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { creatorWhere, requireAccess } from "@/lib/access/server";
import { loadTicker } from "@/lib/accountability-server";
import { CURRENCIES, PAY_TYPES, RATE_PERIODS, readContract, type CreatorContract } from "@/lib/accountability";
import { isDayKey, safeTimeZone, todayIn } from "@/lib/due";
import { invalidateCache } from "@/lib/cache";

/**
 * A creator's contract (pay terms and overdue rules) and their overdue ticker.
 *
 * GET  creatorInfo.contract: the contract, and the ticker settled up to now
 * PUT  creators.contract: save the contract (null clears it)
 */

async function findCreator(id: string, where: Prisma.CreatorWhereInput) {
  return db.creator.findFirst({
    where: { AND: [where, { id }] },
    select: { id: true, name: true, timezone: true, contract: true },
  });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creatorInfo.contract");
    if (gate.error) return gate.error;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(gate.access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });

    const contract = readContract(creator.contract);
    const ticker = contract ? await loadTicker(id) : null;
    // Whoever can set contracts picks the payslip task from the agency's templates
    const templates = gate.access.has("creators.contract")
      ? await db.requestTemplate.findMany({
          where: { agencyId: gate.access.agencyId },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
          take: 500,
        })
      : [];
    return NextResponse.json({
      contract,
      ticker,
      templates,
      today: todayIn(safeTimeZone(creator.timezone)),
    });
  } catch (error) {
    console.error("Error loading a contract:", error);
    return NextResponse.json({ error: "The contract couldn't be loaded" }, { status: 424 });
  }
}

const stepSchema = z.object({
  percent: z.number().min(0).max(100),
  maxTasks: z.number().int().min(0).max(99),
});

const rateSchema = z
  .object({
    from: z.string().refine(isDayKey, "Pick the day each rate starts"),
    amount: z.number().positive("Enter the rate as a number").max(10_000_000),
    currency: z.enum(CURRENCIES),
    per: z.enum(RATE_PERIODS),
    payDays: z.array(z.number().int().min(0).max(31)).max(31),
    raise: z
      .object({
        amount: z.number().positive("Enter the raise as a number").max(10_000_000),
        every: z.number().int().min(1).max(52),
        unit: z.enum(RATE_PERIODS),
        upTo: z.number().positive().max(100_000_000).nullable(),
      })
      .nullable(),
  })
  .refine((r) => (r.per === "week" ? r.payDays.every((d) => d <= 6) && r.payDays.length <= 1 : r.payDays.every((d) => d >= 1)), {
    message: "Pick paydays that fit the rate: days of the month for a monthly rate, one weekday for a weekly one",
  })
  .refine((r) => !r.raise?.upTo || r.raise.upTo > r.amount, { message: "The raise ceiling must be above the starting amount" });

const contractSchema = z.object({
  type: z.enum(PAY_TYPES),
  rates: z
    .array(rateSchema)
    .max(50)
    .refine((rs) => new Set(rs.map((r) => r.from)).size === rs.length, { message: "Two rates can't start on the same day" }),
  accountability: z
    .object({
      enabled: z.boolean(),
      steps: z.array(stepSchema).min(1).max(8),
      repeatLast: z.boolean(),
      capPercent: z.number().min(0).max(100),
      minNoticeDays: z.number().int().min(0).max(60),
      weekStartsOn: z.number().int().min(0).max(6),
      startsOn: z.string().refine(isDayKey, "Pick the day the ticker starts"),
      showCreator: z.boolean(),
    })
    .nullable(),
  commission: z
    .object({
      percent: z.number().gt(0, "Enter the agency's share as a percent").max(100),
      currency: z.enum(CURRENCIES),
      payslipTemplateId: z.string().max(100).nullable(),
      dueDays: z.number().int().min(0).max(365),
    })
    .nullable()
    .optional(),
  customs: z
    .object({
      templateId: z.string().max(100).nullable(),
      tiers: z
        .array(z.object({ withinDays: z.number().gt(0).max(365), percent: z.number().min(0).max(100) }))
        .min(1, "Add at least one delivery time")
        .max(6),
      laterPercent: z.number().min(0).max(100),
      currency: z.enum(CURRENCIES),
    })
    .nullable()
    .optional(),
  visibleToCreator: z.boolean().optional(),
});

const bodySchema = z.object({ contract: contractSchema.nullable() });

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const gate = await requireAccess("creators.contract");
    if (gate.error) return gate.error;
    const { access, session } = gate;
    const { id } = await params;
    const creator = await findCreator(id, creatorWhere(access));
    if (!creator) return NextResponse.json({ error: "Creator not found" }, { status: 404 });

    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Check the contract and try again" },
        { status: 400 }
      );
    }
    for (const templateId of [parsed.data.contract?.commission?.payslipTemplateId, parsed.data.contract?.customs?.templateId]) {
      if (!templateId) continue;
      const ok = await db.requestTemplate.count({ where: { id: templateId, agencyId: access.agencyId } });
      if (!ok) return NextResponse.json({ error: "Pick one of your templates" }, { status: 400 });
    }
    // Stored through readContract, so rates come out sorted and tidy
    const next: CreatorContract | null = parsed.data.contract
      ? readContract({ version: 1, ...parsed.data.contract })
      : null;
    // Overdue rules belong to salaries only
    if (next && next.type !== "salary") next.accountability = null;

    const before = readContract(creator.contract);
    const was = before?.type === "salary" && before.accountability?.enabled ? before.accountability : null;
    const now = next?.type === "salary" && next.accountability?.enabled ? next.accountability : null;
    // Turned on, or its start moved earlier: look back to the start day on the next settle
    const lookBack = !!now && (!was || now.startsOn < was.startsOn);

    await db.creator.update({
      where: { id },
      data: {
        contract: next ? (next as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        ...(lookBack || !now ? { strikesSettledAt: null } : {}),
      },
    });
    await db.activityLog
      .create({
        data: {
          userId: session.user.id,
          action: "creator.contract",
          entityType: "Creator",
          entityId: id,
          metadata: {
            creatorName: creator.name,
            type: next?.type ?? null,
            ticker: !!now,
          },
        },
      })
      .catch(() => {});
    invalidateCache.creator(id, session.user.agencyId);

    const ticker = next ? await loadTicker(id) : null;
    return NextResponse.json({ contract: readContract(next), ticker });
  } catch (error) {
    console.error("Error saving a contract:", error);
    return NextResponse.json({ error: "The contract couldn't be saved. Try again." }, { status: 424 });
  }
}
