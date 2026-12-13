import CodePortalClient from "@/components/CodePortalClient";
import { Clock } from "lucide-react";

export default function TemporalPage() {
  return (
    <CodePortalClient
      actionType="temporal"
      title="Enlace de Acceso Temporal (Viaje)"
      badge="TV Fuera de Casa"
      description="Ingresa el correo de la cuenta para obtener el enlace oficial de Netflix ('Estoy de viaje') y ver temporalmente en otro televisor sin desconectar el hogar principal."
      icon={<Clock className="w-4 h-4 text-amber-400" />}
      themeColor="amber"
      buttonGradient="from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500"
    />
  );
}
