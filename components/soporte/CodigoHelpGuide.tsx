"use client";

import React, { useState } from "react";
import {
  Tv,
  Smartphone,
  ArrowRightCircle,
  Mail,
  Search,
  Clock,
  HelpCircle,
  ShieldCheck,
  Home,
  Plane,
  KeyRound,
  Sparkles,
  ChevronDown,
  AlertTriangle
} from "lucide-react";

interface CodigoHelpGuideProps {
  className?: string;
  compact?: boolean;
  mode?: "portal" | "seller";
}

export default function CodigoHelpGuide({
  className = "",
  compact = false,
  mode = "portal"
}: CodigoHelpGuideProps) {
  const [isExpanded, setIsExpanded] = useState(!compact);

  const steps =
    mode === "seller"
      ? [
          {
            step: 1,
            icon: <Smartphone className="w-4 h-4 text-zinc-300" />,
            title: "Inicia sesión en el televisor o celular",
            desc: "Usa el correo de la cuenta asignada y la contraseña entregada por el Administrador.",
            highlight: "En tu dispositivo"
          },
          {
            step: 2,
            icon: <ArrowRightCircle className="w-4 h-4 text-blue-400" />,
            title: "Solicita el código o enlace desde Netflix",
            desc: "Pulsa 'Obtener código de inicio', 'Estoy de viaje' o 'Actualizar hogar' en la pantalla de Netflix antes de consultar.",
            highlight: "Paso previo clave"
          },
          {
            step: 3,
            icon: <Search className="w-4 h-4 text-emerald-400" />,
            title: "Pulsa 'Extraer Códigos' en tu tarjeta",
            desc: "En cada tarjeta verás el acceso directo a la Terminal de Códigos con el correo ya rellenado; elige la opción que pide Netflix.",
            highlight: "1 clic desde aquí"
          },
          {
            step: 4,
            icon: <Clock className="w-4 h-4 text-amber-400" />,
            title: "Espera entre 30 y 90 segundos si acaba de enviarse",
            desc: "Si pediste otro código consecutivo, pulsa '¿Pediste otro código? Buscar el más reciente' para ignorar códigos anteriores.",
            highlight: "Tiempo real"
          }
        ]
      : [
          {
            step: 1,
            icon: <Smartphone className="w-4 h-4 text-zinc-300" />,
            title: "Primero pide el código en Netflix",
            desc: "En el Smart TV, celular o navegador presiona 'Enviar código', 'Estoy de viaje' o 'Actualizar hogar con Netflix' para que llegue el correo.",
            highlight: "En la pantalla TV"
          },
          {
            step: 2,
            icon: <ArrowRightCircle className="w-4 h-4 text-blue-400" />,
            title: "Elige el tipo de solicitud correcto",
            desc: "Selecciona si necesitas código de 4 dígitos, de 6 dígitos, enlace temporal de viaje o actualización de hogar. Si tienes dudas usa 'Detección Automática'.",
            highlight: "Paso 1 arriba"
          },
          {
            step: 3,
            icon: <Mail className="w-4 h-4 text-sky-400" />,
            title: "Ingresa el correo exacto de la cuenta Netflix",
            desc: "Escribe el correo completo (incluyendo alias +tag si tiene) o selecciónalo de tus sugerencias. No uses aquí tu usuario personal de HogarPro.",
            highlight: "Correo Netflix"
          },
          {
            step: 4,
            icon: <Search className="w-4 h-4 text-emerald-400" />,
            title: "Pulsa Buscar y aguarda hasta 35 segundos",
            desc: "Netflix demora entre 15 y 90 s en entregar el correo. Si aún no llega, presiona 'Volver a intentar' tras unos segundos.",
            highlight: "Tiempo real"
          },
          {
            step: 5,
            icon: <Clock className="w-4 h-4 text-amber-400" />,
            title: "¿Necesitas un 2do o 3er código seguido?",
            desc: "Usa el botón 'Buscar el más reciente' o 'Buscar nuevo enlace' para descartar automáticamente los códigos ya usados.",
            highlight: "Sin repeticiones"
          }
        ];

  return (
    <div
      className={`w-full rounded-3xl bg-[#0D0D10]/95 border border-white/[0.11] p-5 sm:p-7 shadow-2xl backdrop-blur-xl ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-emerald-400 shadow-sm shrink-0">
            <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-bold text-white tracking-tight">
              Guía de Uso: ¿Qué hace cada código y cómo pedirlo?
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Explicación rápida para evitar bloqueos y elegir la opción exacta
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/20 text-emerald-300 text-xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Activo 24/7
          </span>
          {compact && (
            <button
              type="button"
              onClick={() => setIsExpanded((v) => !v)}
              aria-expanded={isExpanded}
              className="shp-pill-secondary px-3 py-1.5 text-xs cursor-pointer"
            >
              <span>{isExpanded ? "Ocultar guía" : "Ver pasos"}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  isExpanded ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="mt-5 pt-4 border-t border-white/[0.08]">
          {/* Steps List */}
          <div className="space-y-2.5 mb-5 sm:mb-6">
            {steps.map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#070709] border border-white/[0.08] hover:border-white/20 transition-all duration-200"
              >
                <div className="shrink-0 w-7 h-7 rounded-full bg-white text-black flex items-center justify-center font-bold text-xs mt-0.5">
                  {item.step}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                    <div className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm text-white min-w-0">
                      <span className="shrink-0">{item.icon}</span>
                      <span className="leading-snug">{item.title}</span>
                    </div>
                    <span className="text-[10px] font-medium text-zinc-300 bg-white/[0.05] border border-white/10 px-2.5 py-0.5 rounded-full shrink-0">
                      {item.highlight}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Crucial Warning: Actualizar Hogar vs Acceso de Viaje */}
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed text-zinc-300">
              <strong className="text-amber-300 font-semibold">Importante en cuentas compartidas por Perfil:</strong> usa{" "}
              <span className="text-white font-medium">Acceso de Viaje</span> para ver temporalmente en un televisor sin sacar a los demás perfiles. Solo usa{" "}
              <span className="text-white font-medium">Actualizar Hogar</span> si eres dueño de la cuenta completa o necesitas fijar el Wi-Fi principal.
            </p>
          </div>

          {/* All 6 Types */}
          <div className="p-4 rounded-2xl bg-[#070709] border border-white/[0.08] text-xs text-zinc-300">
            <div className="mb-3 font-semibold text-zinc-200 text-xs tracking-wider uppercase">
              ¿Qué devuelve cada opción?
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-400 mb-1">
                  <Tv className="w-3.5 h-3.5 shrink-0" />
                  <span>Código de Inicio (4 dígitos)</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Número corto de 4 dígitos para entrar en Smart TV, TV Box o dispositivo nuevo.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
                <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Confirmación (6 dígitos)</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Código de 6 dígitos para validar identidad o inicio de sesión (vigencia ~15 min).
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
                <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                  <Home className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>Actualizar Hogar (Enlace)</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Enlace oficial para confirmar la red Wi-Fi del hogar principal.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
                <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                  <Plane className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Acceso de Viaje (Enlace)</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Enlace temporal (&quot;Estoy de viaje&quot;) ideal cuando compartes pantalla fuera de casa.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
                <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span>Restablecer Clave (Enlace)</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Enlace directo enviado por Netflix para asignar una nueva contraseña.
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
                <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Detección Automática</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Recomendado si no estás seguro: entrega el correo más reciente válido de esa cuenta.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
