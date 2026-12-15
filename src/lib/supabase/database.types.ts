// Database types for supabase/migrations (the core schema, membership votes and peer ratings), written by hand in the exact
// shape `supabase gen types typescript` produces. `npm run db:types` regenerates this file from the
// hosted database and can replace it without any change to the app (see docs/environment-setup.md).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      app_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      body_checkins: {
        Row: {
          body_fat_pct: number | null
          created_at: string
          id: string
          is_join: boolean
          user_id: string
          waist_cm: number | null
          week_start: string
          weight_kg: number | null
        }
        Insert: {
          body_fat_pct?: number | null
          created_at?: string
          id?: string
          is_join?: boolean
          user_id: string
          waist_cm?: number | null
          week_start?: string
          weight_kg?: number | null
        }
        Update: {
          body_fat_pct?: number | null
          created_at?: string
          id?: string
          is_join?: boolean
          user_id?: string
          waist_cm?: number | null
          week_start?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'body_checkins_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          post_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'comments_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comments_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
        ]
      }
      daily_checkins: {
        Row: {
          created_at: string
          day: string
          id: string
          sleep_hours: number | null
          steps_k: number | null
          user_id: string
          workout: boolean | null
        }
        Insert: {
          created_at?: string
          day?: string
          id?: string
          sleep_hours?: number | null
          steps_k?: number | null
          user_id: string
          workout?: boolean | null
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          sleep_hours?: number | null
          steps_k?: number | null
          user_id?: string
          workout?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: 'daily_checkins_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      membership_proposals: {
        Row: {
          admitted_directly: boolean
          candidate_id: string
          created_at: string
          decided_at: string | null
          id: string
          proposed_by: string | null
          status: string
        }
        Insert: {
          admitted_directly?: boolean
          candidate_id: string
          created_at?: string
          decided_at?: string | null
          id?: string
          proposed_by?: string | null
          status?: string
        }
        Update: {
          admitted_directly?: boolean
          candidate_id?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          proposed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'membership_proposals_candidate_id_fkey'
            columns: ['candidate_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'membership_proposals_proposed_by_fkey'
            columns: ['proposed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      memberships: {
        Row: {
          admitted_by: string | null
          joined_at: string
          user_id: string
        }
        Insert: {
          admitted_by?: string | null
          joined_at?: string
          user_id: string
        }
        Update: {
          admitted_by?: string | null
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'memberships_admitted_by_fkey'
            columns: ['admitted_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'memberships_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          body: string
          checkin_id: string | null
          created_at: string
          id: string
          kind: Database['public']['Enums']['post_kind']
          photo_path: string | null
          showing_off_category: Database['public']['Enums']['showing_off_category'] | null
          update_category: Database['public']['Enums']['update_category'] | null
        }
        Insert: {
          author_id: string
          body?: string
          checkin_id?: string | null
          created_at?: string
          id?: string
          kind: Database['public']['Enums']['post_kind']
          photo_path?: string | null
          showing_off_category?: Database['public']['Enums']['showing_off_category'] | null
          update_category?: Database['public']['Enums']['update_category'] | null
        }
        Update: {
          author_id?: string
          body?: string
          checkin_id?: string | null
          created_at?: string
          id?: string
          kind?: Database['public']['Enums']['post_kind']
          photo_path?: string | null
          showing_off_category?: Database['public']['Enums']['showing_off_category'] | null
          update_category?: Database['public']['Enums']['update_category'] | null
        }
        Relationships: [
          {
            foreignKeyName: 'posts_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'posts_checkin_id_fkey'
            columns: ['checkin_id']
            isOneToOne: false
            referencedRelation: 'daily_checkins'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
        }
        Insert: {
          created_at?: string
          display_name: string
          id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
        }
        Relationships: []
      }
      proposal_votes: {
        Row: {
          proposal_id: string
          updated_at: string
          vote: boolean
          voter_id: string
        }
        Insert: {
          proposal_id: string
          updated_at?: string
          vote: boolean
          voter_id: string
        }
        Update: {
          proposal_id?: string
          updated_at?: string
          vote?: boolean
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'proposal_votes_proposal_id_fkey'
            columns: ['proposal_id']
            isOneToOne: false
            referencedRelation: 'membership_proposals'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposal_votes_voter_id_fkey'
            columns: ['voter_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      reactions: {
        Row: {
          created_at: string
          emoji: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'reactions_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reactions_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      weekly_reports: {
        Row: {
          payload: Json
          published_at: string
          week_start: string
        }
        Insert: {
          payload: Json
          published_at?: string
          week_start: string
        }
        Update: {
          payload?: Json
          published_at?: string
          week_start?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          activity: boolean
          nudges: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          activity?: boolean
          nudges?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          activity?: boolean
          nudges?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notification_preferences_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: string
          read_at: string | null
          recipient_id: string
          subject_id: string | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: string
          read_at?: string | null
          recipient_id: string
          subject_id?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          recipient_id?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notifications_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notifications_recipient_id_fkey'
            columns: ['recipient_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      post_ratings: {
        Row: {
          created_at: string
          face_skin: number
          hair: number
          post_id: string
          presentation: number
          rater_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          face_skin: number
          hair: number
          post_id: string
          presentation: number
          rater_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          face_skin?: number
          hair?: number
          post_id?: string
          presentation?: number
          rater_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'post_ratings_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'post_ratings_rater_id_fkey'
            columns: ['rater_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_admit_member: {
        Args: { target: string }
        Returns: undefined
      }
      admin_remove_member: {
        Args: { target: string }
        Returns: undefined
      }
      clean_text: {
        Args: { t: string }
        Returns: string
      }
      current_report_week: {
        Args: never
        Returns: string
      }
      is_admin: {
        Args: never
        Returns: boolean
      }
      is_member: {
        Args: never
        Returns: boolean
      }
      ist_today: {
        Args: never
        Returns: string
      }
      keep_alive: {
        Args: never
        Returns: string
      }
      membership_proposal_list: {
        Args: never
        Returns: {
          admitted_directly: boolean
          candidate_name: string
          created_at: string
          decided_at: string | null
          id: string
          my_vote: boolean | null
          no_count: number
          proposer_name: string | null
          status: string
          yes_count: number
        }[]
      }
      propose_member: {
        Args: { candidate: string }
        Returns: string
      }
      publish_weekly_report: {
        Args: { p_week: string }
        Returns: boolean
      }
      streak_for: {
        Args: { p_user: string; p_week: string }
        Returns: number
      }
      vote_on_proposal: {
        Args: { proposal: string; yes: boolean }
        Returns: string
      }
      waiting_accounts: {
        Args: never
        Returns: {
          created_at: string
          display_name: string
          has_pending_proposal: boolean
          id: string
        }[]
      }
      week_start: {
        Args: { d: string }
        Returns: string
      }
      weekly_body_for: {
        Args: { p_week: string }
        Returns: {
          body_fat_change_pct: number | null
          body_fat_overall_change_pct: number | null
          body_fat_pct: number | null
          display_name: string
          prev_body_fat_pct: number | null
          prev_waist_cm: number | null
          prev_weight_kg: number | null
          user_id: string
          waist_change_cm: number | null
          waist_cm: number | null
          waist_overall_change_cm: number | null
          weight_change_kg: number | null
          weight_kg: number | null
          weight_overall_change_kg: number | null
        }[]
      }
      weekly_metrics_for: {
        Args: { p_week: string }
        Returns: {
          display_name: string
          score: number
          sleep_days: number
          steps_days: number
          targets_hit: number
          user_id: string
          workout_days: number
        }[]
      }
      weekly_report_body: {
        Args: { p_week: string }
        Returns: {
          body_fat_change_pct: number | null
          body_fat_overall_change_pct: number | null
          body_fat_pct: number | null
          display_name: string
          prev_body_fat_pct: number | null
          prev_waist_cm: number | null
          prev_weight_kg: number | null
          user_id: string
          waist_change_cm: number | null
          waist_cm: number | null
          waist_overall_change_cm: number | null
          weight_change_kg: number | null
          weight_kg: number | null
          weight_overall_change_kg: number | null
        }[]
      }
      mark_notifications_read: {
        Args: never
        Returns: number
      }
      notification_list: {
        Args: never
        Returns: {
          actor_id: string | null
          actor_name: string | null
          created_at: string
          id: string
          kind: string
          read_at: string | null
          subject_id: string | null
        }[]
      }
      send_checkin_reminders: {
        Args: never
        Returns: number
      }
      send_weigh_in_reminders: {
        Args: never
        Returns: number
      }
      wants_notification: {
        Args: { recipient: string; category: string }
        Returns: boolean
      }
      pending_ratings: {
        Args: { p_limit?: number }
        Returns: {
          author_name: string
          created_at: string
          post_id: string
        }[]
      }
      post_ratings_for: {
        Args: { p_post_ids: string[] }
        Returns: {
          average_face_skin: number | null
          average_hair: number | null
          average_presentation: number | null
          member_count: number
          my_face_skin: number | null
          my_hair: number | null
          my_presentation: number | null
          overall: number | null
          post_id: string
          rated_count: number
          raters: Json
        }[]
      }
      rate_post: {
        Args: { p_face_skin: number; p_hair: number; p_post: string; p_presentation: number }
        Returns: undefined
      }
      remove_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
    }
    Enums: {
      post_kind: 'update' | 'showing_off' | 'checkin'
      showing_off_category: 'face_skin' | 'hair' | 'lifestyle_presentation' | 'outfit' | 'grooming'
      update_category: 'general' | 'workout' | 'walking' | 'meal' | 'personal_best'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      post_kind: ['update', 'showing_off', 'checkin'],
      showing_off_category: ['face_skin', 'hair', 'lifestyle_presentation', 'outfit', 'grooming'],
      update_category: ['general', 'workout', 'walking', 'meal', 'personal_best'],
    },
  },
} as const
