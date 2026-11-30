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
      collection_products: {
        Row: {
          collection_id: string
          created_at: string
          deployment_environment: string
          product_id: string
          sort_order: number
        }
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
          created_at: string
          delivery_instructions: string | null
          id: string
          is_default: boolean
          label: string
          phone: string
          postal_code: string | null
          province: string | null
          recipient_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          address_line1: string
          address_line2?: string | null
          city: string
          created_at?: string
          delivery_instructions?: string | null
          id?: string
          is_default?: boolean
          label?: string
          phone: string
          postal_code?: string | null
          province?: string | null
          recipient_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          city?: string
          created_at?: string
          delivery_instructions?: string | null
          id?: string
          is_default?: boolean
          label?: string
          phone?: string
          postal_code?: string | null
          province?: string | null
          recipient_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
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
          updated_at: string
          updated_by: string | null
        }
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
          phone_normalized?: string | null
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
          phone_normalized?: string | null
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
        Insert: {
          is_in_stock?: boolean
          low_stock_threshold?: number
          quantity_available?: number
          quantity_on_hand?: number
          quantity_reserved?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          is_in_stock?: boolean
          low_stock_threshold?: number
          quantity_available?: number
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
      order_items: {
        Row: {
          color_snapshot: string | null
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
        }
        Insert: {
          color_snapshot?: string | null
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
        }
        Update: {
          color_snapshot?: string | null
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
          delivery_instructions_snapshot: string | null
          deployment_environment: string
          id: string
          idempotency_key: string
          internal_note: string | null
          order_number: string
          postal_code_snapshot: string | null
          province_snapshot: string | null
          shipping_minor: number
          source: string
          status: string
          status_updated_at: string
          stock_allocation_status: string
          subtotal_minor: number
          total_minor: number
          updated_at: string
          updated_by: string | null
        }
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
          delivery_instructions_snapshot?: string | null
          deployment_environment: string
          id?: string
          idempotency_key: string
          internal_note?: string | null
          order_number: string
          postal_code_snapshot?: string | null
          province_snapshot?: string | null
          shipping_minor?: number
          source: string
          status?: string
          status_updated_at?: string
          stock_allocation_status?: string
          subtotal_minor?: number
          total_minor?: number
          updated_at?: string
          updated_by?: string | null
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
          delivery_instructions_snapshot?: string | null
          deployment_environment?: string
          id?: string
          idempotency_key?: string
          internal_note?: string | null
          order_number?: string
          postal_code_snapshot?: string | null
          province_snapshot?: string | null
          shipping_minor?: number
          source?: string
          status?: string
          status_updated_at?: string
          stock_allocation_status?: string
          subtotal_minor?: number
          total_minor?: number
          updated_at?: string
          updated_by?: string | null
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
      product_media: {
        Row: {
          alt_text: string | null
          created_at: string
          detail_label: string | null
          id: string
          media_role: string
          product_id: string
          sort_order: number
          storage_path: string
          variant_id: string | null
          zoom_storage_path: string | null
        }
        Insert: {
          alt_text?: string | null
          created_at?: string
          detail_label?: string | null
          id?: string
          media_role?: string
          product_id: string
          sort_order?: number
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
          product_id?: string
          sort_order?: number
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
          base_price_minor: number
          category_id: string | null
          compare_at_price_minor: number | null
          created_at: string
          deployment_environment: string
          description: string | null
          fit: string | null
          id: string
          material: string | null
          published_at: string | null
          season: string | null
          slug: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          base_price_minor: number
          category_id?: string | null
          compare_at_price_minor?: number | null
          created_at?: string
          deployment_environment?: string
          description?: string | null
          fit?: string | null
          id?: string
          material?: string | null
          published_at?: string | null
          season?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          base_price_minor?: number
          category_id?: string | null
          compare_at_price_minor?: number | null
          created_at?: string
          deployment_environment?: string
          description?: string | null
          fit?: string | null
          id?: string
          material?: string | null
          published_at?: string | null
          season?: string | null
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
          value_json: Json
        }
        Insert: {
          deployment_environment?: string
          is_published?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value_json?: Json
        }
        Update: {
          deployment_environment?: string
          is_published?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value_json?: Json
        }
        Relationships: []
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
      bootstrap_first_super_admin: {
        Args: { target_user_id: string }
        Returns: undefined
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
