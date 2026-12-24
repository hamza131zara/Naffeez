export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_recovery_requests: {
        Row: {
          alternate_contact: string | null
          approximate_last_purchase: string | null
          created_at: string
          deployment_environment: string
          explanation: string
          full_name: string
          id: string
          previous_order_reference: string | null
          reference_code: string
          registered_email: string
          registered_phone: string | null
          request_ip_hash: string
          request_user_agent: string | null
          reset_email_requested_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          staff_note: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alternate_contact?: string | null
          approximate_last_purchase?: string | null
          created_at?: string
          deployment_environment: string
          explanation: string
          full_name: string
          id?: string
          previous_order_reference?: string | null
          reference_code?: string
          registered_email: string
          registered_phone?: string | null
          request_ip_hash: string
          request_user_agent?: string | null
          reset_email_requested_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          alternate_contact?: string | null
          approximate_last_purchase?: string | null
          created_at?: string
          deployment_environment?: string
          explanation?: string
          full_name?: string
          id?: string
          previous_order_reference?: string | null
          reference_code?: string
          registered_email?: string
          registered_phone?: string | null
          request_ip_hash?: string
          request_user_agent?: string | null
          reset_email_requested_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      auth_login_events: {
        Row: {
          account_key_hash: string
          created_at: string
          deployment_environment: string
          failure_reason: string | null
          id: string
          ip_key_hash: string
          outcome: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_key_hash: string
          created_at?: string
          deployment_environment: string
          failure_reason?: string | null
          id?: string
          ip_key_hash: string
          outcome: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          account_key_hash?: string
          created_at?: string
          deployment_environment?: string
          failure_reason?: string | null
          id?: string
          ip_key_hash?: string
          outcome?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      auth_login_ip_throttles: {
        Row: {
          blocked_until: string | null
          deployment_environment: string
          failed_attempts: number
          ip_key_hash: string
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          deployment_environment: string
          failed_attempts?: number
          ip_key_hash: string
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          blocked_until?: string | null
          deployment_environment?: string
          failed_attempts?: number
          ip_key_hash?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      auth_login_sessions: {
        Row: {
          account_key_hash: string
          authentication_level: string
          created_at: string
          deployment_environment: string
          end_reason: string | null
          ended_at: string | null
          expires_at: string | null
          id: string
          ip_key_hash: string
          last_seen_at: string
          session_id: string
          status: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_key_hash: string
          authentication_level?: string
          created_at?: string
          deployment_environment: string
          end_reason?: string | null
          ended_at?: string | null
          expires_at?: string | null
          id?: string
          ip_key_hash: string
          last_seen_at?: string
          session_id: string
          status?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          account_key_hash?: string
          authentication_level?: string
          created_at?: string
          deployment_environment?: string
          end_reason?: string | null
          ended_at?: string | null
          expires_at?: string | null
          id?: string
          ip_key_hash?: string
          last_seen_at?: string
          session_id?: string
          status?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      auth_login_throttles: {
        Row: {
          account_key_hash: string
          blocked_until: string | null
          deployment_environment: string
          failed_attempts: number
          ip_key_hash: string
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          account_key_hash: string
          blocked_until?: string | null
          deployment_environment: string
          failed_attempts?: number
          ip_key_hash: string
          updated_at?: string
          window_started_at?: string
        }
        Update: {
          account_key_hash?: string
          blocked_until?: string | null
          deployment_environment?: string
          failed_attempts?: number
          ip_key_hash?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      auth_recovery_throttles: {
        Row: {
          blocked_until: string | null
          deployment_environment: string
          ip_key_hash: string
          request_count: number
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          deployment_environment: string
          ip_key_hash: string
          request_count?: number
          window_started_at?: string
        }
        Update: {
          blocked_until?: string | null
          deployment_environment?: string
          ip_key_hash?: string
          request_count?: number
          window_started_at?: string
        }
        Relationships: []
      }
      auth_security_settings: {
        Row: {
          deployment_environment: string
          ip_attempt_limit: number
          ip_block_seconds: number
          ip_window_seconds: number
          login_protection_enabled: boolean
          require_admin_turnstile: boolean
          require_recovery_turnstile: boolean
          second_attempt_cooldown_seconds: number
          session_history_days: number
          third_attempt_cooldown_seconds: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          deployment_environment: string
          ip_attempt_limit?: number
          ip_block_seconds?: number
          ip_window_seconds?: number
          login_protection_enabled?: boolean
          require_admin_turnstile?: boolean
          require_recovery_turnstile?: boolean
          second_attempt_cooldown_seconds?: number
          session_history_days?: number
          third_attempt_cooldown_seconds?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          deployment_environment?: string
          ip_attempt_limit?: number
          ip_block_seconds?: number
          ip_window_seconds?: number
          login_protection_enabled?: boolean
          require_admin_turnstile?: boolean
          require_recovery_turnstile?: boolean
          second_attempt_cooldown_seconds?: number
          session_history_days?: number
          third_attempt_cooldown_seconds?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          deployment_environment: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deployment_environment?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          deployment_environment?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_payment_methods: {
        Row: {
          account_reference: string | null
          account_title: string | null
          bank_name: string | null
          created_at: string
          created_by: string | null
          deployment_environment: string
          display_name: string
          id: string
          instructions: string | null
          is_active: boolean
          method_code: string
          provider_name: string | null
          qr_storage_path: string | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          account_reference?: string | null
          account_title?: string | null
          bank_name?: string | null
          created_at?: string
          created_by?: string | null
          deployment_environment: string
          display_name: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          method_code: string
          provider_name?: string | null
          qr_storage_path?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_reference?: string | null
          account_title?: string | null
          bank_name?: string | null
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          display_name?: string
          id?: string
          instructions?: string | null
          is_active?: boolean
          method_code?: string
          provider_name?: string | null
          qr_storage_path?: string | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      checkout_settings: {
        Row: {
          checkout_enabled: boolean
          cod_reservation_hours: number
          deployment_environment: string
          proof_review_hours: number
          qr_reservation_minutes: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          checkout_enabled?: boolean
          cod_reservation_hours?: number
          deployment_environment: string
          proof_review_hours?: number
          qr_reservation_minutes?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          checkout_enabled?: boolean
          cod_reservation_hours?: number
          deployment_environment?: string
          proof_review_hours?: number
          qr_reservation_minutes?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      collection_products: {
        Row: {
          collection_id: string
          created_at: string
          deployment_environment: string
          product_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          deployment_environment?: string
          product_id: string
          sort_order?: number
        }
        Update: {
          collection_id?: string
          created_at?: string
          deployment_environment?: string
          product_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "collection_products_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          created_at: string
          deployment_environment: string
          description: string | null
          ends_at: string | null
          id: string
          name: string
          slug: string
          starts_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deployment_environment?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          name: string
          slug: string
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deployment_environment?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          name?: string
          slug?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          address_line1: string
          address_line2: string | null
          city: string
          contact_email: string | null
          created_at: string
          delivery_instructions: string | null
          id: string
          is_default: boolean
          label: string
          phone: string
          postal_code: string | null
          province: string | null
          recipient_name: string
          second_phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_line1: string
          address_line2?: string | null
          city: string
          contact_email?: string | null
          created_at?: string
          delivery_instructions?: string | null
          id?: string
          is_default?: boolean
          label?: string
          phone: string
          postal_code?: string | null
          province?: string | null
          recipient_name: string
          second_phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          city?: string
          contact_email?: string | null
          created_at?: string
          delivery_instructions?: string | null
          id?: string
          is_default?: boolean
          label?: string
          phone?: string
          postal_code?: string | null
          province?: string | null
          recipient_name?: string
          second_phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string
          deployment_environment: string
          event_type: string
          href: string
          id: string
          order_id: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          dedupe_key: string
          deployment_environment: string
          event_type: string
          href: string
          id?: string
          order_id?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string
          deployment_environment?: string
          event_type?: string
          href?: string
          id?: string
          order_id?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_profiles: {
        Row: {
          created_at: string
          full_name: string
          marketing_email_opt_in: boolean
          marketing_opt_in_source: string | null
          marketing_opted_in_at: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          marketing_email_opt_in?: boolean
          marketing_opt_in_source?: string | null
          marketing_opted_in_at?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          marketing_email_opt_in?: boolean
          marketing_opt_in_source?: string | null
          marketing_opted_in_at?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          created_by: string | null
          deployment_environment: string
          email: string | null
          full_name: string
          id: string
          internal_note: string | null
          linked_user_id: string | null
          phone: string
          phone_normalized: string | null
          second_phone: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deployment_environment: string
          email?: string | null
          full_name: string
          id?: string
          internal_note?: string | null
          linked_user_id?: string | null
          phone: string
          phone_normalized?: never
          second_phone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          email?: string | null
          full_name?: string
          id?: string
          internal_note?: string | null
          linked_user_id?: string | null
          phone?: string
          phone_normalized?: never
          second_phone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      delivery_zones: {
        Row: {
          city_name: string
          cod_enabled: boolean
          created_at: string
          created_by: string | null
          deployment_environment: string
          free_shipping_min_minor: number | null
          id: string
          is_active: boolean
          is_countrywide: boolean
          postal_prefix: string | null
          prepaid_enabled: boolean
          priority: number
          province_name: string | null
          shipping_fee_minor: number | null
          updated_at: string
          updated_by: string | null
          zone_name: string
        }
        ComputedFields: never
        Insert: {
          city_name: string
          cod_enabled?: boolean
          created_at?: string
          created_by?: string | null
          deployment_environment: string
          free_shipping_min_minor?: number | null
          id?: string
          is_active?: boolean
          is_countrywide?: boolean
          postal_prefix?: string | null
          prepaid_enabled?: boolean
          priority?: number
          province_name?: string | null
          shipping_fee_minor?: number | null
          updated_at?: string
          updated_by?: string | null
          zone_name: string
        }
        Update: {
          city_name?: string
          cod_enabled?: boolean
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          free_shipping_min_minor?: number | null
          id?: string
          is_active?: boolean
          is_countrywide?: boolean
          postal_prefix?: string | null
          prepaid_enabled?: boolean
          priority?: number
          province_name?: string | null
          shipping_fee_minor?: number | null
          updated_at?: string
          updated_by?: string | null
          zone_name?: string
        }
        Relationships: []
      }
      gift_card_transactions: {
        Row: {
          actor_id: string | null
          amount_delta_minor: number
          balance_after_minor: number
          created_at: string
          deployment_environment: string
          gift_card_id: string
          id: string
          order_id: string | null
          reason: string | null
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount_delta_minor: number
          balance_after_minor: number
          created_at?: string
          deployment_environment: string
          gift_card_id: string
          id?: string
          order_id?: string | null
          reason?: string | null
          transaction_type: string
        }
        Update: {
          actor_id?: string | null
          amount_delta_minor?: number
          balance_after_minor?: number
          created_at?: string
          deployment_environment?: string
          gift_card_id?: string
          id?: string
          order_id?: string | null
          reason?: string | null
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_card_transactions_gift_card_id_fkey"
            columns: ["gift_card_id"]
            isOneToOne: false
            referencedRelation: "gift_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gift_card_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_cards: {
        Row: {
          assigned_user_id: string | null
          balance_minor: number
          code_hash: string
          code_suffix: string
          created_at: string
          created_by: string | null
          deployment_environment: string
          expires_at: string | null
          id: string
          initial_balance_minor: number
          recipient_email: string | null
          starts_at: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_user_id?: string | null
          balance_minor: number
          code_hash: string
          code_suffix: string
          created_at?: string
          created_by?: string | null
          deployment_environment: string
          expires_at?: string | null
          id?: string
          initial_balance_minor: number
          recipient_email?: string | null
          starts_at?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assigned_user_id?: string | null
          balance_minor?: number
          code_hash?: string
          code_suffix?: string
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          expires_at?: string | null
          id?: string
          initial_balance_minor?: number
          recipient_email?: string | null
          starts_at?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      inventory_levels: {
        Row: {
          is_in_stock: boolean
          low_stock_threshold: number
          quantity_available: number
          quantity_on_hand: number
          quantity_reserved: number
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          is_in_stock?: never
          low_stock_threshold?: number
          quantity_available?: never
          quantity_on_hand?: number
          quantity_reserved?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          is_in_stock?: never
          low_stock_threshold?: number
          quantity_available?: never
          quantity_on_hand?: number
          quantity_reserved?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_levels_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: true
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          movement_type: string
          quantity_delta: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          movement_type: string
          quantity_delta: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          variant_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          movement_type?: string
          quantity_delta?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_reservations: {
        Row: {
          created_at: string
          deducted_at: string | null
          deployment_environment: string
          expires_at: string | null
          id: string
          order_id: string
          quantity: number
          released_at: string | null
          reservation_status: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deducted_at?: string | null
          deployment_environment: string
          expires_at?: string | null
          id?: string
          order_id: string
          quantity: number
          released_at?: string | null
          reservation_status?: string
          variant_id: string
        }
        Update: {
          created_at?: string
          deducted_at?: string | null
          deployment_environment?: string
          expires_at?: string | null
          id?: string
          order_id?: string
          quantity?: number
          released_at?: string | null
          reservation_status?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_reservations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_volume_allocations: {
        Row: {
          allocation_status: string
          created_at: string
          deployment_environment: string
          id: string
          order_id: string
          order_item_id: string
          quantity: number
          reservation_id: string
          unit_cost_minor: number | null
          updated_at: string
          variant_id: string
          volume_item_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_status?: string
          created_at?: string
          deployment_environment: string
          id?: string
          order_id: string
          order_item_id: string
          quantity: number
          reservation_id: string
          unit_cost_minor?: number | null
          updated_at?: string
          variant_id: string
          volume_item_id: string
        }
        Update: {
          allocation_status?: string
          created_at?: string
          deployment_environment?: string
          id?: string
          order_id?: string
          order_item_id?: string
          quantity?: number
          reservation_id?: string
          unit_cost_minor?: number | null
          updated_at?: string
          variant_id?: string
          volume_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_volume_allocations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_volume_allocations_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_volume_allocations_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "inventory_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_volume_allocations_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_volume_allocations_volume_item_id_fkey"
            columns: ["volume_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_volume_items"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_volume_items: {
        Row: {
          created_at: string
          deployment_environment: string
          id: string
          quantity_available: number
          quantity_received: number
          quantity_reserved: number
          quantity_sold: number
          quantity_written_off: number
          unit_cost_minor: number | null
          updated_at: string
          variant_id: string
          volume_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deployment_environment: string
          id?: string
          quantity_available?: number
          quantity_received: number
          quantity_reserved?: number
          quantity_sold?: number
          quantity_written_off?: number
          unit_cost_minor?: number | null
          updated_at?: string
          variant_id: string
          volume_id: string
        }
        Update: {
          created_at?: string
          deployment_environment?: string
          id?: string
          quantity_available?: number
          quantity_received?: number
          quantity_reserved?: number
          quantity_sold?: number
          quantity_written_off?: number
          unit_cost_minor?: number | null
          updated_at?: string
          variant_id?: string
          volume_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_volume_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_volume_items_volume_id_fkey"
            columns: ["volume_id"]
            isOneToOne: false
            referencedRelation: "inventory_volumes"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_volumes: {
        Row: {
          created_at: string
          created_by: string | null
          deployment_environment: string
          id: string
          notes: string | null
          received_on: string
          supplier_name: string | null
          updated_at: string
          updated_by: string | null
          volume_code: string
          volume_label: string
          volume_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deployment_environment: string
          id?: string
          notes?: string | null
          received_on?: string
          supplier_name?: string | null
          updated_at?: string
          updated_by?: string | null
          volume_code: string
          volume_label: string
          volume_type: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          id?: string
          notes?: string | null
          received_on?: string
          supplier_name?: string | null
          updated_at?: string
          updated_by?: string | null
          volume_code?: string
          volume_label?: string
          volume_type?: string
        }
        Relationships: []
      }
      invoice_number_sequences: {
        Row: {
          deployment_environment: string
          last_value: number
          sequence_year: number
        }
        ComputedFields: never
        Insert: {
          deployment_environment: string
          last_value: number
          sequence_year: number
        }
        Update: {
          deployment_environment?: string
          last_value?: number
          sequence_year?: number
        }
        Relationships: []
      }
      journal_articles: {
        Row: {
          author_name: string
          body_markdown: string
          category: string
          cover_alt_text: string | null
          cover_storage_path: string | null
          created_at: string
          created_by: string | null
          deployment_environment: string
          excerpt: string | null
          id: string
          is_featured: boolean
          published_at: string | null
          slug: string
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          body_markdown?: string
          category?: string
          cover_alt_text?: string | null
          cover_storage_path?: string | null
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          excerpt?: string | null
          id?: string
          is_featured?: boolean
          published_at?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          author_name?: string
          body_markdown?: string
          category?: string
          cover_alt_text?: string | null
          cover_storage_path?: string | null
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          excerpt?: string | null
          id?: string
          is_featured?: boolean
          published_at?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notification_outbox: {
        Row: {
          attempts: number
          channel: string
          created_at: string
          dedupe_key: string
          deployment_environment: string
          event_type: string
          id: string
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          order_id: string
          payload_json: NonNullable<Json>
          provider_message_id: string | null
          recipient_email: string | null
          recipient_type: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel?: string
          created_at?: string
          dedupe_key: string
          deployment_environment: string
          event_type: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          order_id: string
          payload_json?: NonNullable<Json>
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_type: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          channel?: string
          created_at?: string
          dedupe_key?: string
          deployment_environment?: string
          event_type?: string
          id?: string
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string
          order_id?: string
          payload_json?: NonNullable<Json>
          provider_message_id?: string | null
          recipient_email?: string | null
          recipient_type?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          from_status: string | null
          id: string
          note: string | null
          order_id: string
          to_status: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          from_status?: string | null
          id?: string
          note?: string | null
          order_id: string
          to_status?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          from_status?: string | null
          id?: string
          note?: string | null
          order_id?: string
          to_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_invoices: {
        Row: {
          created_at: string
          deployment_environment: string
          id: string
          invoice_number: string
          invoice_year: number
          issued_at: string
          order_id: string
          snapshot_json: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deployment_environment: string
          id?: string
          invoice_number: string
          invoice_year: number
          issued_at?: string
          order_id: string
          snapshot_json: NonNullable<Json>
        }
        Update: {
          created_at?: string
          deployment_environment?: string
          id?: string
          invoice_number?: string
          invoice_year?: number
          issued_at?: string
          order_id?: string
          snapshot_json?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "order_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          category_id_snapshot: string | null
          color_snapshot: string | null
          cost_is_complete: boolean
          cost_of_goods_minor: number | null
          created_at: string
          id: string
          line_number: number
          line_total_minor: number
          order_id: string
          product_id: string | null
          quantity: number
          size_snapshot: string | null
          sku_snapshot: string | null
          title_snapshot: string
          unit_price_minor: number
          variant_id: string | null
          voucher_discount_minor: number
        }
        ComputedFields: never
        Insert: {
          category_id_snapshot?: string | null
          color_snapshot?: string | null
          cost_is_complete?: boolean
          cost_of_goods_minor?: number | null
          created_at?: string
          id?: string
          line_number: number
          line_total_minor: number
          order_id: string
          product_id?: string | null
          quantity: number
          size_snapshot?: string | null
          sku_snapshot?: string | null
          title_snapshot: string
          unit_price_minor: number
          variant_id?: string | null
          voucher_discount_minor?: number
        }
        Update: {
          category_id_snapshot?: string | null
          color_snapshot?: string | null
          cost_is_complete?: boolean
          cost_of_goods_minor?: number | null
          created_at?: string
          id?: string
          line_number?: number
          line_total_minor?: number
          order_id?: string
          product_id?: string | null
          quantity?: number
          size_snapshot?: string | null
          sku_snapshot?: string | null
          title_snapshot?: string
          unit_price_minor?: number
          variant_id?: string | null
          voucher_discount_minor?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_payments: {
        Row: {
          account_reference_snapshot: string | null
          account_title_snapshot: string | null
          amount_due_minor: number
          amount_paid_minor: number
          bank_name_snapshot: string | null
          created_at: string
          customer_reference: string | null
          deployment_environment: string
          display_name_snapshot: string | null
          id: string
          instructions_snapshot: string | null
          method_code: string
          order_id: string
          payment_status: string
          qr_storage_path_snapshot: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_reference_snapshot?: string | null
          account_title_snapshot?: string | null
          amount_due_minor: number
          amount_paid_minor?: number
          bank_name_snapshot?: string | null
          created_at?: string
          customer_reference?: string | null
          deployment_environment: string
          display_name_snapshot?: string | null
          id?: string
          instructions_snapshot?: string | null
          method_code: string
          order_id: string
          payment_status: string
          qr_storage_path_snapshot?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          account_reference_snapshot?: string | null
          account_title_snapshot?: string | null
          amount_due_minor?: number
          amount_paid_minor?: number
          bank_name_snapshot?: string | null
          created_at?: string
          customer_reference?: string | null
          deployment_environment?: string
          display_name_snapshot?: string | null
          id?: string
          instructions_snapshot?: string | null
          method_code?: string
          order_id?: string
          payment_status?: string
          qr_storage_path_snapshot?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_line1_snapshot: string
          address_line2_snapshot: string | null
          city_snapshot: string
          created_at: string
          created_by: string | null
          currency: string
          customer_email_snapshot: string | null
          customer_id: string
          customer_name_snapshot: string
          customer_note: string | null
          customer_phone_snapshot: string
          customer_second_phone_snapshot: string | null
          delivery_instructions_snapshot: string | null
          deployment_environment: string
          discount_minor: number
          gift_card_minor: number
          id: string
          idempotency_key: string
          internal_note: string | null
          order_number: string
          postal_code_snapshot: string | null
          province_snapshot: string | null
          reservation_expires_at: string | null
          shipping_minor: number
          source: string
          status: string
          status_updated_at: string
          stock_allocation_status: string
          stock_reserved_at: string | null
          subtotal_minor: number
          total_minor: number
          updated_at: string
          updated_by: string | null
          user_id: string | null
          voucher_code_snapshot: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1_snapshot: string
          address_line2_snapshot?: string | null
          city_snapshot: string
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_email_snapshot?: string | null
          customer_id: string
          customer_name_snapshot: string
          customer_note?: string | null
          customer_phone_snapshot: string
          customer_second_phone_snapshot?: string | null
          delivery_instructions_snapshot?: string | null
          deployment_environment: string
          discount_minor?: number
          gift_card_minor?: number
          id?: string
          idempotency_key: string
          internal_note?: string | null
          order_number: string
          postal_code_snapshot?: string | null
          province_snapshot?: string | null
          reservation_expires_at?: string | null
          shipping_minor?: number
          source: string
          status?: string
          status_updated_at?: string
          stock_allocation_status?: string
          stock_reserved_at?: string | null
          subtotal_minor?: number
          total_minor?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          voucher_code_snapshot?: string | null
        }
        Update: {
          address_line1_snapshot?: string
          address_line2_snapshot?: string | null
          city_snapshot?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_email_snapshot?: string | null
          customer_id?: string
          customer_name_snapshot?: string
          customer_note?: string | null
          customer_phone_snapshot?: string
          customer_second_phone_snapshot?: string | null
          delivery_instructions_snapshot?: string | null
          deployment_environment?: string
          discount_minor?: number
          gift_card_minor?: number
          id?: string
          idempotency_key?: string
          internal_note?: string | null
          order_number?: string
          postal_code_snapshot?: string | null
          province_snapshot?: string | null
          reservation_expires_at?: string | null
          shipping_minor?: number
          source?: string
          status?: string
          status_updated_at?: string
          stock_allocation_status?: string
          stock_reserved_at?: string | null
          subtotal_minor?: number
          total_minor?: number
          updated_at?: string
          updated_by?: string | null
          user_id?: string | null
          voucher_code_snapshot?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_proofs: {
        Row: {
          created_at: string
          customer_reference: string | null
          deployment_environment: string
          file_size_bytes: number
          id: string
          mime_type: string
          order_id: string
          order_payment_id: string
          proof_status: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_reference?: string | null
          deployment_environment: string
          file_size_bytes: number
          id?: string
          mime_type: string
          order_id: string
          order_payment_id: string
          proof_status?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          customer_reference?: string | null
          deployment_environment?: string
          file_size_bytes?: number
          id?: string
          mime_type?: string
          order_id?: string
          order_payment_id?: string
          proof_status?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_proofs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_proofs_order_payment_id_fkey"
            columns: ["order_payment_id"]
            isOneToOne: false
            referencedRelation: "order_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      product_media: {
        Row: {
          alt_text: string | null
          created_at: string
          detail_label: string | null
          id: string
          media_role: string
          media_type: string
          poster_storage_path: string | null
          product_id: string
          sort_order: number
          source_provider: string
          storage_path: string
          variant_id: string | null
          zoom_storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          created_at?: string
          detail_label?: string | null
          id?: string
          media_role?: string
          media_type?: string
          poster_storage_path?: string | null
          product_id: string
          sort_order?: number
          source_provider?: string
          storage_path: string
          variant_id?: string | null
          zoom_storage_path?: string | null
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          detail_label?: string | null
          id?: string
          media_role?: string
          media_type?: string
          poster_storage_path?: string | null
          product_id?: string
          sort_order?: number
          source_provider?: string
          storage_path?: string
          variant_id?: string | null
          zoom_storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_variant_same_product_fk"
            columns: ["variant_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id", "product_id"]
          },
        ]
      }
      product_variants: {
        Row: {
          color_code: string | null
          color_name: string | null
          created_at: string
          deployment_environment: string
          id: string
          is_active: boolean
          price_override_minor: number | null
          product_id: string
          size_label: string | null
          sku: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_code?: string | null
          color_name?: string | null
          created_at?: string
          deployment_environment?: string
          id?: string
          is_active?: boolean
          price_override_minor?: number | null
          product_id: string
          size_label?: string | null
          sku?: string | null
          updated_at?: string
        }
        Update: {
          color_code?: string | null
          color_name?: string | null
          created_at?: string
          deployment_environment?: string
          id?: string
          is_active?: boolean
          price_override_minor?: number | null
          product_id?: string
          size_label?: string | null
          sku?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          audience: string
          base_price_minor: number
          category_id: string | null
          compare_at_price_minor: number | null
          created_at: string
          deployment_environment: string
          description: string | null
          fit: string | null
          id: string
          material: string | null
          product_type: string | null
          published_at: string | null
          season: string | null
          size_guide_slug: string | null
          slug: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          base_price_minor: number
          category_id?: string | null
          compare_at_price_minor?: number | null
          created_at?: string
          deployment_environment?: string
          description?: string | null
          fit?: string | null
          id?: string
          material?: string | null
          product_type?: string | null
          published_at?: string | null
          season?: string | null
          size_guide_slug?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string
          base_price_minor?: number
          category_id?: string | null
          compare_at_price_minor?: number | null
          created_at?: string
          deployment_environment?: string
          description?: string | null
          fit?: string | null
          id?: string
          material?: string | null
          product_type?: string | null
          published_at?: string | null
          season?: string | null
          size_guide_slug?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      promotion_vouchers: {
        Row: {
          allowed_category_ids: string[]
          allowed_product_ids: string[]
          code: string
          created_at: string
          created_by: string | null
          deployment_environment: string
          description: string | null
          ends_at: string | null
          event_name: string | null
          excluded_category_ids: string[]
          excluded_product_ids: string[]
          first_order_only: boolean
          fixed_amount_minor: number | null
          id: string
          is_active: boolean
          max_discount_minor: number | null
          min_subtotal_minor: number
          per_customer_redemption_limit: number
          percent_off: number | null
          reward_type: string
          starts_at: string
          title: string
          total_redemption_limit: number | null
          updated_at: string
          updated_by: string | null
          voucher_category: string
        }
        ComputedFields: never
        Insert: {
          allowed_category_ids?: string[]
          allowed_product_ids?: string[]
          code: string
          created_at?: string
          created_by?: string | null
          deployment_environment: string
          description?: string | null
          ends_at?: string | null
          event_name?: string | null
          excluded_category_ids?: string[]
          excluded_product_ids?: string[]
          first_order_only?: boolean
          fixed_amount_minor?: number | null
          id?: string
          is_active?: boolean
          max_discount_minor?: number | null
          min_subtotal_minor?: number
          per_customer_redemption_limit?: number
          percent_off?: number | null
          reward_type: string
          starts_at?: string
          title: string
          total_redemption_limit?: number | null
          updated_at?: string
          updated_by?: string | null
          voucher_category?: string
        }
        Update: {
          allowed_category_ids?: string[]
          allowed_product_ids?: string[]
          code?: string
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          description?: string | null
          ends_at?: string | null
          event_name?: string | null
          excluded_category_ids?: string[]
          excluded_product_ids?: string[]
          first_order_only?: boolean
          fixed_amount_minor?: number | null
          id?: string
          is_active?: boolean
          max_discount_minor?: number | null
          min_subtotal_minor?: number
          per_customer_redemption_limit?: number
          percent_off?: number | null
          reward_type?: string
          starts_at?: string
          title?: string
          total_redemption_limit?: number | null
          updated_at?: string
          updated_by?: string | null
          voucher_category?: string
        }
        Relationships: []
      }
      store_pages: {
        Row: {
          body_markdown: string
          created_at: string
          created_by: string | null
          deployment_environment: string
          id: string
          meta_description: string | null
          published_at: string | null
          slug: string
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          id?: string
          meta_description?: string | null
          published_at?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body_markdown?: string
          created_at?: string
          created_by?: string | null
          deployment_environment?: string
          id?: string
          meta_description?: string | null
          published_at?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      storefront_content: {
        Row: {
          deployment_environment: string
          is_published: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value_json: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          deployment_environment?: string
          is_published?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value_json?: NonNullable<Json>
        }
        Update: {
          deployment_environment?: string
          is_published?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value_json?: NonNullable<Json>
        }
        Relationships: []
      }
      voucher_redemptions: {
        Row: {
          created_at: string
          deployment_environment: string
          discount_minor: number
          id: string
          order_id: string
          user_id: string
          voucher_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deployment_environment: string
          discount_minor: number
          id?: string
          order_id: string
          user_id: string
          voucher_id: string
        }
        Update: {
          created_at?: string
          deployment_environment?: string
          discount_minor?: number
          id?: string
          order_id?: string
          user_id?: string
          voucher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voucher_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voucher_redemptions_voucher_id_fkey"
            columns: ["voucher_id"]
            isOneToOne: false
            referencedRelation: "promotion_vouchers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      current_admin_membership: {
        Row: {
          created_at: string | null
          is_active: boolean | null
          role: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          is_active?: boolean | null
          role?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          is_active?: boolean | null
          role?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_create_manual_order: {
        Args: {
          p_actor_id: string
          p_customer: Json
          p_customer_note: string
          p_environment: string
          p_idempotency_key: string
          p_internal_note: string
          p_items: Json
          p_shipping_minor: number
          p_source: string
        }
        Returns: Json
      }
      admin_create_product_size_matrix: {
        Args: {
          p_actor_id: string
          p_color_code: string
          p_color_name: string
          p_environment: string
          p_items: Json
          p_price_override_minor: number
          p_product_id: string
          p_sku_prefix: string
          p_source_variant_id: string
        }
        Returns: Json
      }
      admin_get_private_store_settings: {
        Args: { p_actor_id: string }
        Returns: {
          setting_key: string
          updated_at: string
          value_json: Json
        }[]
      }
      admin_get_private_store_settings_for_environment: {
        Args: { p_actor_id: string; p_environment: string }
        Returns: {
          setting_key: string
          updated_at: string
          value_json: Json
        }[]
      }
      admin_issue_gift_card: {
        Args: {
          p_actor_id: string
          p_balance_minor: number
          p_code_hash: string
          p_code_suffix: string
          p_environment: string
          p_expires_at: string
          p_recipient_email: string
        }
        Returns: Json
      }
      admin_receive_inventory_volume: {
        Args: {
          p_actor_id: string
          p_environment: string
          p_items: Json
          p_notes: string
          p_received_on: string
          p_supplier_name: string
          p_volume_code: string
          p_volume_label: string
          p_volume_type: string
        }
        Returns: Json
      }
      admin_record_audit_event: {
        Args: {
          p_action: string
          p_actor_id: string
          p_after_json?: Json
          p_before_json?: Json
          p_entity_id?: string
          p_entity_type: string
        }
        Returns: string
      }
      admin_review_checkout_payment: {
        Args: {
          p_actor_id: string
          p_decision: string
          p_environment: string
          p_payment_id: string
          p_reason?: string
        }
        Returns: Json
      }
      admin_set_variant_inventory: {
        Args: {
          p_actor_id: string
          p_low_stock_threshold: number
          p_quantity_on_hand: number
          p_reason: string
          p_variant_id: string
        }
        Returns: Json
      }
      admin_set_variant_inventory_for_environment: {
        Args: {
          p_actor_id: string
          p_environment: string
          p_low_stock_threshold: number
          p_quantity_on_hand: number
          p_reason: string
          p_variant_id: string
        }
        Returns: Json
      }
      admin_transition_manual_order: {
        Args: {
          p_actor_id: string
          p_environment: string
          p_note?: string
          p_order_id: string
          p_target_status: string
        }
        Returns: Json
      }
      admin_update_manual_customer: {
        Args: {
          p_actor_id: string
          p_customer_id: string
          p_email: string
          p_environment: string
          p_full_name: string
          p_internal_note: string
          p_phone: string
        }
        Returns: Json
      }
      admin_update_manual_order_note: {
        Args: {
          p_actor_id: string
          p_environment: string
          p_internal_note: string
          p_order_id: string
        }
        Returns: Json
      }
      admin_upsert_private_store_setting: {
        Args: { p_actor_id: string; p_key: string; p_value: Json }
        Returns: string
      }
      admin_upsert_private_store_setting_for_environment: {
        Args: {
          p_actor_id: string
          p_environment: string
          p_key: string
          p_value: Json
        }
        Returns: string
      }
      auth_check_login_gate: {
        Args: {
          p_account_key_hash: string
          p_environment: string
          p_ip_key_hash: string
        }
        Returns: Json
      }
      auth_check_recovery_gate: {
        Args: { p_environment: string; p_ip_key_hash: string }
        Returns: Json
      }
      auth_record_login_event: {
        Args: {
          p_account_key_hash: string
          p_authentication_level?: string
          p_environment: string
          p_failure_reason?: string
          p_ip_key_hash: string
          p_outcome: string
          p_session_expires_at?: string
          p_session_id?: string
          p_user_agent?: string
          p_user_id?: string
        }
        Returns: Json
      }
      bootstrap_first_super_admin: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      checkout_create_order: {
        Args: {
          p_address_id: string
          p_environment: string
          p_gift_card_hash?: string
          p_idempotency_key: string
          p_items: Json
          p_payment_method_code: string
          p_user_id: string
          p_voucher_code?: string
        }
        Returns: Json
      }
      checkout_preview_quote: {
        Args: {
          p_address_id: string
          p_environment: string
          p_gift_card_hash?: string
          p_items: Json
          p_payment_method_code: string
          p_user_id: string
          p_voucher_code?: string
        }
        Returns: Json
      }
      checkout_submit_payment_proof: {
        Args: {
          p_customer_reference?: string
          p_environment: string
          p_file_size_bytes: number
          p_mime_type: string
          p_order_id: string
          p_storage_path: string
          p_user_id: string
        }
        Returns: string
      }
      claim_notification_outbox: {
        Args: { p_environment: string; p_limit?: number }
        Returns: {
          attempts: number
          channel: string
          created_at: string
          dedupe_key: string
          deployment_environment: string
          event_type: string
          id: string
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string
          order_id: string
          payload_json: NonNullable<Json>
          provider_message_id: string | null
          recipient_email: string | null
          recipient_type: string
          sent_at: string | null
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notification_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ensure_order_invoice_snapshot: {
        Args: { p_environment: string; p_order_id: string }
        Returns: Json
      }
      release_expired_checkout_reservations: {
        Args: { p_environment: string }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
