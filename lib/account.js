// An application that makes your account on the same page: your saved job-site email and a new password go into its own boxes.
// Only on the known application systems, only into empty boxes, and never on a page that merely signs you in.
import { canSignIn } from "./sites.js";
export async function newAccount(target, url) {
  if (!canSignIn(url)) return false;
  const { login } = await chrome.storage.session.get("login");
  if (!login?.email || !login?.password) return false;
  await chrome.scripting.executeScript({ target, files: ["lib/signin.js"] });
  return !!(await chrome.scripting.executeScript({ target, func: (c) => globalThis.__jrSignIn.choose(c), args: [login] }))[0]?.result;
}
