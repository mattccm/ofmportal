/**
 * Spanish, by area. Each area file maps the English sentence (exactly as the
 * code writes it, fill-ins and all) to Spanish: neutral Latin American
 * Spanish, "tú", warm and short, as the English reads.
 */
import core from "./core";
import shell from "./shell";
import request from "./request";
import account from "./account";
import auth from "./auth";
import messages from "./messages";
import report from "./report";

export const ES: Readonly<Record<string, string>> = {
  ...core,
  ...shell,
  ...request,
  ...account,
  ...auth,
  ...messages,
  ...report,
};
