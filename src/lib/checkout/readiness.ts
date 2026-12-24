export type CheckoutReadinessZone = {
  id: string;
  zone_name: string;
  is_active: boolean;
  shipping_fee_minor: number | null;
  free_shipping_min_minor: number | null;
  cod_enabled: boolean;
  prepaid_enabled: boolean;
};

export type CheckoutReadinessMethod = {
  method_code: string;
  is_active: boolean;
};

export type CheckoutReadiness = {
  ready: boolean;
  activeZoneCount: number;
  activePaymentMethodCount: number;
  warnings: string[];
};

export function getCheckoutReadiness(
  zones: CheckoutReadinessZone[],
  methods: CheckoutReadinessMethod[]
): CheckoutReadiness {
  const activeZones = zones.filter((zone) => zone.is_active);
  const activeMethods = new Set(methods.filter((method) => method.is_active).map((method) => method.method_code));
  const warnings: string[] = [];

  if (activeZones.length === 0) warnings.push("Add and activate at least one delivery zone.");
  if (activeMethods.size === 0) warnings.push("Activate at least one payment method with complete customer instructions.");

  for (const zone of activeZones) {
    if (zone.shipping_fee_minor === null) {
      warnings.push(zone.zone_name + ": enter the delivery fee below the free-shipping threshold. Use 0.00 when delivery is free.");
    }
    const codAvailable = zone.cod_enabled && activeMethods.has("cod");
    const prepaidAvailable = zone.prepaid_enabled
      && (activeMethods.has("easypaisa") || activeMethods.has("bank_transfer"));
    if (!codAvailable && !prepaidAvailable) {
      warnings.push(zone.zone_name + ": enable a payment method that is active for this zone.");
    }
  }

  return {
    ready: warnings.length === 0,
    activeZoneCount: activeZones.length,
    activePaymentMethodCount: activeMethods.size,
    warnings
  };
}

/**
 * Checkout can be entered when at least one active zone is completely usable.
 * A different active zone with an unfinished fee must not block customers in
 * a configured zone; the quote RPC still validates the customer's actual city
 * and refuses an order for an unpriced/unavailable destination.
 */
export function canStartCheckout(
  zones: CheckoutReadinessZone[],
  methods: CheckoutReadinessMethod[]
): boolean {
  const activeMethods = new Set(
    methods.filter((method) => method.is_active).map((method) => method.method_code)
  );

  return zones.some((zone) => {
    if (!zone.is_active || zone.shipping_fee_minor === null) return false;
    const codAvailable = zone.cod_enabled && activeMethods.has("cod");
    const prepaidAvailable = zone.prepaid_enabled
      && (activeMethods.has("easypaisa") || activeMethods.has("bank_transfer"));
    return codAvailable || prepaidAvailable;
  });
}
