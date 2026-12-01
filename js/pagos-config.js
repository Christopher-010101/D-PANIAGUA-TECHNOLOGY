/* Configuración pública del checkout D'Paniagua Technology.
 * PayPal requiere completar la migración y sus secretos en Supabase.
 * No pongas el Client Secret ni otras claves privadas en el navegador.
 */
window.DP_PAYMENT_CONFIG = {
  // El Client ID es público; el Client Secret solo va en Supabase Edge Function Secrets.
  paypalClientId: "",
  whatsappNumber: "18296726146"
};
