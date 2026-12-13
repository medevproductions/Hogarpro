import CodePortalClient from "@/components/CodePortalClient";
import { Home } from "lucide-react";

export default function ActualizarPage() {
  return (
    <CodePortalClient
      actionType="actualizar"
      title="Actualizar Hogar Principal"
      badge="Wi-Fi Principal"
      description="Ingresa el correo de la cuenta para obtener el enlace enviado por Netflix y confirmar la red del hogar principal (útil para TV principal)."
      icon={<Home className="w-4 h-4 text-blue-400" />}
      themeColor="blue"
      buttonGradient="from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500"
    />
  );
}
