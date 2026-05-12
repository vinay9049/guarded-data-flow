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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_settings: {
        Row: {
          device_enabled: boolean
          frequency_enabled: boolean
          full_access_max: number
          id: boolean
          limited_access_max: number
          sensitivity_high_mult: number
          sensitivity_low_mult: number
          sensitivity_medium_mult: number
          time_based_enabled: boolean
          updated_at: string
        }
        Insert: {
          device_enabled?: boolean
          frequency_enabled?: boolean
          full_access_max?: number
          id?: boolean
          limited_access_max?: number
          sensitivity_high_mult?: number
          sensitivity_low_mult?: number
          sensitivity_medium_mult?: number
          time_based_enabled?: boolean
          updated_at?: string
        }
        Update: {
          device_enabled?: boolean
          frequency_enabled?: boolean
          full_access_max?: number
          id?: boolean
          limited_access_max?: number
          sensitivity_high_mult?: number
          sensitivity_low_mult?: number
          sensitivity_medium_mult?: number
          time_based_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      app_feedback: {
        Row: {
          category: string
          created_at: string
          id: string
          message: string
          resolved: boolean
          subject: string
          user_id: string
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          message: string
          resolved?: boolean
          subject: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          message?: string
          resolved?: boolean
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          asset_id: string | null
          contract_id: string | null
          created_at: string
          decision: string | null
          details: string | null
          device_fingerprint: string | null
          device_score: number | null
          event_type: string
          frequency_score: number | null
          id: string
          reasons: string[] | null
          risk_score: number | null
          status: string
          time_score: number | null
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          asset_id?: string | null
          contract_id?: string | null
          created_at?: string
          decision?: string | null
          details?: string | null
          device_fingerprint?: string | null
          device_score?: number | null
          event_type: string
          frequency_score?: number | null
          id?: string
          reasons?: string[] | null
          risk_score?: number | null
          status: string
          time_score?: number | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          asset_id?: string | null
          contract_id?: string | null
          created_at?: string
          decision?: string | null
          details?: string | null
          device_fingerprint?: string | null
          device_score?: number | null
          event_type?: string
          frequency_score?: number | null
          id?: string
          reasons?: string[] | null
          risk_score?: number | null
          status?: string
          time_score?: number | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      contract_notifications: {
        Row: {
          actor_id: string | null
          contract_id: string
          created_at: string
          id: string
          message: string
          read_at: string | null
          recipient_id: string
          type: string
        }
        Insert: {
          actor_id?: string | null
          contract_id: string
          created_at?: string
          id?: string
          message: string
          read_at?: string | null
          recipient_id: string
          type: string
        }
        Update: {
          actor_id?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          message?: string
          read_at?: string | null
          recipient_id?: string
          type?: string
        }
        Relationships: []
      }
      contract_ratings: {
        Row: {
          comment: string | null
          contract_id: string
          created_at: string
          id: string
          ratee_id: string
          rater_id: string
          rating: number
        }
        Insert: {
          comment?: string | null
          contract_id: string
          created_at?: string
          id?: string
          ratee_id: string
          rater_id: string
          rating: number
        }
        Update: {
          comment?: string | null
          contract_id?: string
          created_at?: string
          id?: string
          ratee_id?: string
          rater_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_ratings_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          asset_id: string
          consumer_id: string
          created_at: string
          delete_requested_by: string | null
          expiry_date: string
          id: string
          provider_id: string
          revoked: boolean
        }
        Insert: {
          asset_id: string
          consumer_id: string
          created_at?: string
          delete_requested_by?: string | null
          expiry_date: string
          id?: string
          provider_id: string
          revoked?: boolean
        }
        Update: {
          asset_id?: string
          consumer_id?: string
          created_at?: string
          delete_requested_by?: string | null
          expiry_date?: string
          id?: string
          provider_id?: string
          revoked?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "contracts_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "data_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      data_assets: {
        Row: {
          asset_type: string
          created_at: string
          description: string | null
          file_name: string | null
          file_path: string | null
          file_size: number | null
          id: string
          provider_id: string
          sensitivity: string
          text_content: string | null
          title: string
        }
        Insert: {
          asset_type: string
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          provider_id: string
          sensitivity?: string
          text_content?: string | null
          title: string
        }
        Update: {
          asset_type?: string
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size?: number | null
          id?: string
          provider_id?: string
          sensitivity?: string
          text_content?: string | null
          title?: string
        }
        Relationships: []
      }
      known_devices: {
        Row: {
          fingerprint: string
          first_seen: string
          id: string
          last_seen: string
          user_id: string
        }
        Insert: {
          fingerprint: string
          first_seen?: string
          id?: string
          last_seen?: string
          user_id: string
        }
        Update: {
          fingerprint?: string
          first_seen?: string
          id?: string
          last_seen?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          contract_id: string
          created_at: string
          id: string
          read_at: string | null
          sender_id: string
        }
        Insert: {
          content: string
          contract_id: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id: string
        }
        Update: {
          content?: string
          contract_id?: string
          created_at?: string
          id?: string
          read_at?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consumer_can_access_asset: {
        Args: { _asset_id: string; _consumer_id: string }
        Returns: boolean
      }
      delete_my_account: { Args: never; Returns: undefined }
      evaluate_access_risk: {
        Args: {
          _consumer_id: string
          _contract_id: string
          _device_fingerprint: string
        }
        Returns: {
          contract_valid: boolean
          decision: string
          device_score: number
          frequency_score: number
          reasons: string[]
          risk_score: number
          sensitivity: string
          time_score: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_contract_party: {
        Args: { _contract_id: string; _user_id: string }
        Returns: boolean
      }
      is_contract_valid: {
        Args: { _consumer_id: string; _contract_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "provider" | "consumer"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "provider", "consumer"],
    },
  },
} as const
