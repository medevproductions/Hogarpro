import CodePortalClient from "@/components/CodePortalClient";
import { ShieldCheck } from "lucide-react";

export default function ConfirmarPage() {
  return (
    <CodePortalClient
      actionType="login_confirm"
      title="Código de Confirmación (6 Dígitos)"
      badge="6 Dígitos Verificación"
      description="Ingresa el correo de la cuenta para obtener el código numérico de 6 dígitos enviado por Netflix para validar el acceso."
      icon={<ShieldCheck className="w-4 h-4 text-purple-400" />}
      themeColor="purple"
      buttonGradient="from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500"
    />
  );
}
