"use client";

import React, { useState, useEffect } from "react";
import { Mail } from "lucide-react";

interface HogarProEmailInputProps {
  value: string;
  onChange: (fullEmail: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  disabled?: boolean;
  id?: string;
}

export default function HogarProEmailInput({
  value,
  onChange,
  placeholder = "usuario",
  required = false,
  className = "",
  disabled = false,
  id
}: HogarProEmailInputProps) {
  const extractPrefix = (val: string): string => {
    if (!val) return "";
    let clean = val.trim().toLowerCase();
    if (clean.includes("@")) {
      clean = clean.split("@")[0];
    }
    return clean.replace(/[^a-z0-9._-]/g, "");
  };

  const [prefix, setPrefix] = useState<string>(() => extractPrefix(value));

  useEffect(() => {
    setPrefix(extractPrefix(value));
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.toLowerCase().trim();
    const cleanPrefix = rawVal.includes("@") ? rawVal.split("@")[0] : rawVal;
    const sanitized = cleanPrefix.replace(/[^a-z0-9._-]/g, "");
    setPrefix(sanitized);

    const fullEmail = sanitized ? `${sanitized}@hogarpro.com` : "";
    onChange(fullEmail);
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="relative flex items-center">
        <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />

        <input
          id={id}
          type="text"
          autoComplete="username"
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          value={prefix}
          onChange={handleChange}
          aria-label="Usuario de HogarPro (@hogarpro.com)"
          className="w-full bg-[#09090B] border border-white/15 rounded-xl pl-10 pr-32 sm:pr-36 py-2.5 text-sm text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-white/40 focus:ring-2 focus:ring-white/10 transition font-sans"
        />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-zinc-300 text-[11px] sm:text-xs font-mono select-none pointer-events-none">
          <span>@hogarpro.com</span>
        </div>
      </div>
      <p className="text-[11px] text-zinc-400 leading-snug">
        Escribe solo tu usuario{prefix ? <>: se guardará como <span className="font-mono text-zinc-200">{prefix}@hogarpro.com</span></> : " (el sistema agrega @hogarpro.com automáticamente)"}.
      </p>
    </div>
  );
}
