export const passwordHelp = "Use 15 to 128 characters. Try several unrelated words. Avoid common phrases, repeated patterns and your email.";
export function passwordIssue(password: string, email?: string) {
  const folded = password.normalize("NFKC").trim().toLowerCase();
  if ([...password].length < 15 || password.length > 128 || !folded) return passwordHelp;
  const plain = folded.replace(/[^\p{L}\p{N}]/gu, "");
  const common = /^(?:password|passw[o0]rd|letmein|welcome|qwerty(?:uiop)?|iloveyou|admin|changeme|primetime50|primefit50|abc123|1234567890|abcdefghijklmnopqrstuvwxyz)[0-9]*$/;
  if (new Set([...folded]).size < 5 || /^(.{1,12})\1+$/u.test(folded) || common.test(plain) ||
      "123456789012345678901234567890".includes(folded) ||
      "abcdefghijklmnopqrstuvwxyz".includes(folded) ||
      (email && folded.includes(email.toLowerCase())))
    return "Choose a less predictable password without repeated patterns or your email address.";
}
