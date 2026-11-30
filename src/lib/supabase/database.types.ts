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
      inventory_levels: {
        Row: {
          is_in_stock: boolean
          low_stock_threshold: number
          quantity_on_hand: number
          quantity_reserved: number
          updated_at: string
          variant_id: string
        }
        Insert: {
          is_in_stock?: boolean
          low_stock_threshold?: number
          quantity_on_hand?: number
          quantity_reserved?: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          is_in_stock?: boolean
          low_stock_threshold?: number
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
      storefront_content: {
        Row: { key: string; deployment_environment: string; value_json: Json; is_published: boolean; updated_by: string | null; updated_at: string }
        Insert: { key: string; deployment_environment?: string; value_json?: Json; is_published?: boolean; updated_by?: string | null; updated_at?: string }
        Update: { key?: string; deployment_environment?: string; value_json?: Json; is_published?: boolean; updated_by?: string | null; updated_at?: string }
        Relationships: []
      }
      journal_articles: {
        Row: {
          id: string; deployment_environment: string; title: string; slug: string; excerpt: string | null; body_markdown: string;
          category: string; cover_storage_path: string | null; cover_alt_text: string | null;
          author_name: string; is_featured: boolean; status: string; published_at: string | null;
          created_by: string | null; updated_by: string | null; created_at: string; updated_at: string
        }
        Insert: {
          id?: string; deployment_environment?: string; title: string; slug: string; excerpt?: string | null; body_markdown?: string;
          category?: string; cover_storage_path?: string | null; cover_alt_text?: string | null;
          author_name?: string; is_featured?: boolean; status?: string; published_at?: string | null;
          created_by?: string | null; updated_by?: string | null; created_at?: string; updated_at?: string
        }
        Update: {
          id?: string; deployment_environment?: string; title?: string; slug?: string; excerpt?: string | null; body_markdown?: string;
          category?: string; cover_storage_path?: string | null; cover_alt_text?: string | null;
          author_name?: string; is_featured?: boolean; status?: string; published_at?: string | null;
          created_by?: string | null; updated_by?: string | null; created_at?: string; updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          base_price_minor: number
          compare_at_price_minor?: number | null
          compare_at_price_minor: number | null
          category_id: string | null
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
          compare_at_price_minor?: number | null
          category_id?: string | null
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
          id: string
          deployment_environment: string
          slug: string
          title: string
          meta_description: string | null
          body_markdown: string
          status: string
          published_at: string | null
          created_by: string | null
          updated_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          deployment_environment?: string
          slug: string
          title: string
          meta_description?: string | null
          body_markdown?: string
          status?: string
          published_at?: string | null
          created_by?: string | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          deployment_environment?: string
          slug?: string
          title?: string
          meta_description?: string | null
          body_markdown?: string
          status?: string
          published_at?: string | null
          created_by?: string | null
          updated_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      current_admin_membership: {
        Row: { created_at: string; is_active: boolean; role: string; user_id: string }
        Relationships: []
      }
    }
    Functions: {
      bootstrap_first_super_admin: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      admin_set_variant_inventory_for_environment: {
        Args: { p_actor_id: string; p_variant_id: string; p_environment: string; p_quantity_on_hand: number; p_low_stock_threshold: number; p_reason: string }
        Returns: Json
      }
      admin_get_private_store_settings_for_environment: {
        Args: { p_actor_id: string; p_environment: string }
        Returns: { setting_key: string; value_json: Json; updated_at: string }[]
      }
      admin_upsert_private_store_setting_for_environment: {
        Args: { p_actor_id: string; p_environment: string; p_key: string; p_value: Json }
        Returns: string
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
