import CodePortalClient from "@/components/CodePortalClient";
import { Zap } from "lucide-react";

export default function CodigoPage() {
  return (
    <CodePortalClient
      actionType="login_code"
      title="Código de Inicio (4 Dígitos)"
      badge="4 Dígitos TV"
      description="Ingresa el correo de la cuenta para obtener el código numérico de 4 dígitos para iniciar sesión en Smart TV o celular."
      icon={<Zap className="w-4 h-4 text-emerald-400" />}
      themeColor="emerald"
      buttonGradient="from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500"
    />
  );
}
