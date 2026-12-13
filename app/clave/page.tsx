import CodePortalClient from "@/components/CodePortalClient";
import { Lock } from "lucide-react";

export default function ClavePage() {
  return (
    <CodePortalClient
      actionType="reset_password"
      title="Restablecer Contraseña"
      badge="Cambio de Clave"
      description="Ingresa el correo de la cuenta para obtener el enlace oficial de Netflix para cambiar la contraseña."
      icon={<Lock className="w-4 h-4 text-rose-400" />}
      themeColor="rose"
      buttonGradient="from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500"
    />
  );
}
