"use client";

/**
 * "Add Employee" — the teal rebuild of the directory's create form.
 *
 * Creates the Auth user and the profile document through the same
 * `createEmployee` action as before; the only new fields are the job title and
 * the starting status, both of which the action now persists.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createEmployee } from "@/lib/clientActions";
import { JOB_TITLES, DEFAULT_JOB_TITLE } from "@/lib/constants/roles";
import { MAX_PRIORITY } from "@/lib/constants/distribution";
import { UserPlus, X, Eye, EyeOff, Check, AlertTriangle } from "lucide-react";
import { TealHeader } from "./employeeChrome";

const LABEL_CLASS = "block text-[12px] tracking-[0.9px] text-[#7e918f] uppercase";
const INPUT_CLASS =
  "w-full rounded-lg border border-[#dceae8] bg-[#f7fbfa] px-4 py-3 text-[15px] text-[#2b3a39] outline-none transition-colors placeholder:text-[#9aacaa] focus:border-[#4f9c99] focus:bg-white focus:ring-2 focus:ring-[#4f9c99]/15 disabled:opacity-60";

/** Readable, unambiguous characters only — this gets read aloud or copied by hand. */
function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join("");
}

export function AddEmployeeModal({
  getIdToken,
  onClose,
  onCreated,
}: {
  getIdToken: () => Promise<string>;
  onClose: () => void;
  onCreated: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [jobTitle, setJobTitle] = useState<string>(DEFAULT_JOB_TITLE);
  const [status, setStatus] = useState<"ACTIVE" | "DISABLED">("ACTIVE");
  const [priority, setPriority] = useState(MAX_PRIORITY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "unset";
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // Move focus to the error so a screen reader announces why submit failed.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) return setError("Enter the employee's full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email address.");
    if (password.length < 8) return setError("The password must be at least 8 characters.");

    setBusy(true);
    try {
      const res = await createEmployee(await getIdToken(), {
        name: name.trim(),
        email: email.trim(),
        password,
        priority,
        jobTitle,
        status,
      });
      if (res.ok) onCreated(`${name.trim()} added to the team.`);
      else setError(res.error || "Could not create the account.");
    } catch {
      setError("A network error occurred while creating the account.");
    } finally {
      setBusy(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center px-4 py-8 sm:px-6">
      <div className="animate-modal-fade fixed inset-0 bg-[#1e3a38]/45" onClick={onClose} aria-hidden />

      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label="Add employee"
        className="animate-modal-pop relative z-10 grid max-h-full w-full max-w-[600px] grid-rows-[auto_1fr_auto] overflow-hidden rounded-2xl bg-white shadow-[0_26px_70px_rgba(18,54,52,0.32)]"
      >
        <TealHeader
          compact
          icon={<UserPlus size={22} />}
          eyebrow="Directory"
          title="Add Employee"
          subtitle="They sign in with this email and change the password on first login."
          actions={
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <X size={19} />
            </button>
          }
        />

        <div className="teal-scrollbar min-h-0 space-y-5 overflow-y-auto px-6 py-6 sm:px-7">
          {error && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#f0c4bd] bg-[#fdeeeb] px-4 py-3 text-[13px] text-[#a33a29] outline-none"
            >
              <AlertTriangle size={15} className="mt-px shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <label className="block space-y-2">
            <span className={LABEL_CLASS}>
              Full Name <span className="text-[#e05a4a]">*</span>
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ayesha Khan"
              autoComplete="name"
              disabled={busy}
              className={INPUT_CLASS}
            />
          </label>

          <label className="block space-y-2">
            <span className={LABEL_CLASS}>
              Email Address <span className="text-[#e05a4a]">*</span>
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              autoComplete="off"
              disabled={busy}
              className={INPUT_CLASS}
            />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="emp-password" className={LABEL_CLASS}>
                Temporary Password <span className="text-[#e05a4a]">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setPassword(generatePassword());
                  setShowPassword(true);
                }}
                className="text-[13.5px] text-[#2f7d78] transition-colors hover:underline"
              >
                Generate
              </button>
            </div>
            <div className="relative">
              <input
                id="emp-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                disabled={busy}
                className={`${INPUT_CLASS} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-[#7e918f] transition-colors hover:text-[#2f7d78]"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <p className="text-[13px] text-[#9aacaa]">
              Share it once — they&rsquo;ll be asked to set their own on first sign-in.
            </p>
          </div>

          <div className="h-px bg-[#e6f1f0]" />

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className={LABEL_CLASS}>Role</span>
              <select
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                disabled={busy}
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {JOB_TITLES.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-2">
              <span className={LABEL_CLASS}>Status</span>
              <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Status">
                {(["ACTIVE", "DISABLED"] as const).map((value) => {
                  const selected = status === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setStatus(value)}
                      className={`rounded-lg border px-4 py-3 text-[15px] transition-colors ${
                        selected
                          ? "border-[#3f8f8a] bg-[#3f8f8a] text-white"
                          : "border-[#dceae8] bg-white text-[#5b6d6b] hover:border-[#8cc3bf]"
                      }`}
                    >
                      {value === "ACTIVE" ? "Active" : "Inactive"}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <label className="block space-y-2">
            <span className={LABEL_CLASS}>Lane Priority (1 = first in line)</span>
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              disabled={busy}
              className={`${INPUT_CLASS} cursor-pointer`}
            >
              {Array.from({ length: MAX_PRIORITY }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Priority {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[#e6f1f0] px-6 py-5 sm:px-7">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-full border border-[#cfe2e0] bg-white px-7 py-3 text-[15px] text-[#5b6d6b] transition-colors hover:bg-[#f3faf9] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-2.5 rounded-full bg-[#3f8f8a] px-8 py-3 text-[15px] text-white transition-colors hover:bg-[#2f7d78] disabled:opacity-50 sm:flex-none"
          >
            <Check size={18} />
            <span>{busy ? "Creating…" : "Create Account"}</span>
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
