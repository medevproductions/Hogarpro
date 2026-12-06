"use client";

import React from "react";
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
  Info
} from "lucide-react";

interface CodigoHelpGuideProps {
  className?: string;
  compact?: boolean;
}

export default function CodigoHelpGuide({ className = "" }: CodigoHelpGuideProps) {
  const steps = [
    {
      step: 1,
      icon: <Smartphone className="w-4 h-4 text-slate-400" />,
      title: "Inicia sesión en Netflix",
      desc: "Ve a tu Smart TV, TV Box, computadora o celular e inicia sesión con el correo y contraseña de tu cuenta.",
      highlight: "En tu pantalla"
    },
    {
      step: 2,
      icon: <ArrowRightCircle className="w-4 h-4 text-blue-400" />,
      title: "Solicita el código o enlace en pantalla",
      desc: "En Netflix, presiona la opción 'Estoy de viaje', 'Actualizar hogar con Netflix' o pide el código de inicio de sesión.",
      highlight: "Opción en Netflix"
    },
    {
      step: 3,
      icon: <Mail className="w-4 h-4 text-sky-400" />,
      title: "Escribe el correo de tu cuenta en el buscador",
      desc: "Ingresa la dirección exacta de correo de tu cuenta de Netflix en la barra de búsqueda de esta página.",
      highlight: "Tu correo exacto"
    },
    {
      step: 4,
      icon: <Search className="w-4 h-4 text-emerald-400" />,
      title: "Pulsa Buscar y espera la respuesta",
      desc: "Haz clic en el botón 'Buscar Código'. El sistema rastreará los servidores de Netflix en tiempo real.",
      highlight: "Tiempo real"
    },
    {
      step: 5,
      icon: <Clock className="w-4 h-4 text-amber-400" />,
      title: "Si no aparece, reintenta en 1 o 2 minutos",
      desc: "Netflix puede demorar entre 30 y 90 segundos en despachar el correo. Si no aparece de inmediato, vuelve a presionar Buscar.",
      highlight: "Despacho Netflix"
    }
  ];

  return (
    <div className={`w-full rounded-3xl bg-[#0D0D10]/95 border border-white/[0.11] p-5 sm:p-7 shadow-2xl backdrop-blur-xl ${className}`}>
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-emerald-400 shadow-sm shrink-0">
            <HelpCircle className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-bold text-white tracking-tight">
              Guía de Ayuda: ¿Cómo obtener tus códigos?
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Instrucciones paso a paso para extraer códigos y enlaces de Netflix en segundos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/20 text-emerald-300 text-xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Servicio Activo 24/7
          </span>
        </div>
      </div>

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
                  <span className="truncate">{item.title}</span>
                </div>
                <span className="text-[10px] font-medium text-zinc-400 bg-white/[0.05] border border-white/10 px-2.5 py-0.5 rounded-full shrink-0">
                  {item.highlight}
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {item.desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Explanation Cards */}
      <div className="p-4 rounded-2xl bg-[#070709] border border-white/[0.08] text-xs text-zinc-300">
        <div className="flex items-center gap-2 mb-3 font-semibold text-zinc-200 text-xs tracking-wider">
          <Info className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Tipos de Códigos y Enlaces Soportados</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="p-3.5 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-400 mb-1">
              <Tv className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs">Código de Inicio (4 dígitos)</span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Para iniciar sesión en Smart TV o TV Box. Formato numérico de 4 dígitos.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
            <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs">Código de Confirmación (6 dígitos)</span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Código numérico de 6 dígitos para validar acceso. Válido por 15 minutos.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#0D0D10] border border-white/[0.08]">
            <div className="flex items-center gap-1.5 font-semibold text-white mb-1">
              <Home className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs">Enlaces Directos HTTPS</span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Para &apos;Actualizar Hogar&apos; o &apos;Estoy de viaje&apos;. Enlace oficial directo para confirmar con 1 clic.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
