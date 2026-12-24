export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  public: {
    Tables: {
      admin_actions: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          target: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          target: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          target?: string
        }
        Relationships: [
          {
            foreignKeyName: 'admin_actions_actor_id_fkey'
            columns: ['actor_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      app_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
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
        ComputedFields: never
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
          mention_ids: string[]
          post_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          mention_ids?: string[]
          post_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          mention_ids?: string[]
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
        ComputedFields: never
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
      member_goals: {
        Row: {
          created_at: string
          ends_on: string
          kind: string
          starts_on: string
          target: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on: string
          kind: string
          starts_on?: string
          target: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_on?: string
          kind?: string
          starts_on?: string
          target?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'member_goals_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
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
        ComputedFields: never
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
        ComputedFields: never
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
      notification_preferences: {
        Row: {
          activity: boolean
          nudges: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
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
        ComputedFields: never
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
      photo_removals: {
        Row: {
          bucket: string
          path: string
          queued_at: string
        }
        ComputedFields: never
        Insert: {
          bucket?: string
          path: string
          queued_at?: string
        }
        Update: {
          bucket?: string
          path?: string
          queued_at?: string
        }
        Relationships: []
      }
      poll_options: {
        Row: {
          id: string
          label: string
          post_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          post_id: string
          sort_order: number
        }
        Update: {
          id?: string
          label?: string
          post_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: 'poll_options_post_id_fkey'
            columns: ['post_id']
            isOneToOne: false
            referencedRelation: 'posts'
            referencedColumns: ['id']
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string
          option_id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'poll_votes_option_fkey'
            columns: ['option_id', 'post_id']
            isOneToOne: false
            referencedRelation: 'poll_options'
            referencedColumns: ['id', 'post_id']
          },
          {
            foreignKeyName: 'poll_votes_user_id_fkey'
            columns: ['user_id']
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
        ComputedFields: never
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
      pokes: {
        Row: {
          created_at: string
          day: string
          poker_id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day?: string
          poker_id: string
          target_id: string
        }
        Update: {
          created_at?: string
          day?: string
          poker_id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'pokes_poker_id_fkey'
            columns: ['poker_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pokes_target_id_fkey'
            columns: ['target_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      posts: {
        Row: {
          author_id: string | null
          body: string
          checkin_id: string | null
          created_at: string
          edited_at: string | null
          id: string
          kind: Database['public']['Enums']['post_kind']
          photo_path: string | null
          recap_awards: Json | null
          recap_week: string | null
          showing_off_category: Database['public']['Enums']['showing_off_category'] | null
          update_category: Database['public']['Enums']['update_category'] | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string
          checkin_id?: string | null
          created_at?: string
          edited_at?: string | null
          id?: string
          kind: Database['public']['Enums']['post_kind']
          photo_path?: string | null
          recap_awards?: Json | null
          recap_week?: string | null
          showing_off_category?: Database['public']['Enums']['showing_off_category'] | null
          update_category?: Database['public']['Enums']['update_category'] | null
        }
        Update: {
          author_id?: string | null
          body?: string
          checkin_id?: string | null
          created_at?: string
          edited_at?: string | null
          id?: string
          kind?: Database['public']['Enums']['post_kind']
          photo_path?: string | null
          recap_awards?: Json | null
          recap_week?: string | null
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
        ComputedFields: never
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
      progress_photos: {
        Row: {
          created_at: string
          id: string
          path: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          path: string
          user_id: string
          week_start?: string
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: 'progress_photos_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      proposal_votes: {
        Row: {
          proposal_id: string
          updated_at: string
          vote: boolean
          voter_id: string
        }
        ComputedFields: never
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
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_user_id_fkey'
            columns: ['user_id']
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
        ComputedFields: never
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
          payload: NonNullable<Json>
          published_at: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          payload: NonNullable<Json>
          published_at?: string
          week_start: string
        }
        Update: {
          payload?: NonNullable<Json>
          published_at?: string
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_admit_member: { Args: { target: string }; Returns: undefined }
      admin_publish_missed_report: { Args: { p_week: string }; Returns: boolean }
      admin_remove_member: { Args: { target: string }; Returns: undefined }
      checked_in_today: {
        Args: Record<PropertyKey, never>
        Returns: {
          checked_in: boolean
          display_name: string
          user_id: string
        }[]
      }
      clean_text: { Args: { t: string }; Returns: string }
      create_poll: { Args: { p_options: string[]; p_question: string }; Returns: string }
      current_report_week: { Args: Record<PropertyKey, never>; Returns: string }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      ghost_member_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          checkin_days_14: number
          display_name: string
          last_checkin_day: string
          last_post_at: string
          notifications_on: boolean
          push_enabled: boolean
          user_id: string
        }[]
      }
      ghost_missed_report_weeks: { Args: Record<PropertyKey, never>; Returns: string[] }
      home_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          open_vote_count: number
          pending_rating_count: number
          unread_count: number
          waiting_count: number
        }[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_member: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_photo_path: { Args: { p_owner: string; p_path: string }; Returns: boolean }
      ist_today: { Args: Record<PropertyKey, never>; Returns: string }
      keep_alive: { Args: Record<PropertyKey, never>; Returns: string }
      log_admin_action: { Args: { p_action: string; p_target: string }; Returns: undefined }
      mark_notifications_read: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      membership_proposal_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          admitted_directly: boolean
          candidate_name: string
          created_at: string
          decided_at: string
          id: string
          my_vote: boolean
          no_count: number
          proposer_name: string
          status: string
          yes_count: number
          yes_needed: number
        }[]
      }
      my_received_ratings: {
        Args: { p_limit?: number }
        Returns: {
          avg_face_skin: number
          avg_hair: number
          avg_presentation: number
          post_id: string
          posted_at: string
          rated_count: number
        }[]
      }
      notification_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          actor_id: string
          actor_name: string
          created_at: string
          id: string
          kind: string
          read_at: string
          subject_id: string
        }[]
      }
      notify_comment_event: {
        Args: {
          p_actor: string
          p_kind: string
          p_post: string
          p_recipient: string
        }
        Returns: undefined
      }
      own_report_weeks: {
        Args: { p_limit?: number }
        Returns: {
          sleep_days: number
          steps_days: number
          streak: number
          targets_hit: number
          week_start: string
          workout_days: number
        }[]
      }
      pending_ratings: {
        Args: { p_limit?: number }
        Returns: {
          author_name: string
          created_at: string
          post_id: string
        }[]
      }
      poke: { Args: { target: string }; Returns: undefined }
      poke_targets: {
        Args: Record<PropertyKey, never>
        Returns: {
          checked_in_today: boolean
          display_name: string
          id: string
          poked_today: boolean
        }[]
      }
      post_ratings_for: {
        Args: { p_post_ids: string[] }
        Returns: {
          average_face_skin: number
          average_hair: number
          average_presentation: number
          member_count: number
          my_face_skin: number
          my_hair: number
          my_presentation: number
          overall: number
          post_id: string
          rated_count: number
          raters: Json
        }[]
      }
      propose_member: { Args: { candidate: string }; Returns: string }
      publish_weekly_report: { Args: { p_week: string }; Returns: boolean }
      purge_expired_history: { Args: { p_today?: string }; Returns: Json }
      rate_post: {
        Args: {
          p_face_skin: number
          p_hair: number
          p_post: string
          p_presentation: number
        }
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
      send_checkin_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      send_comeback_nudges: { Args: { p_today?: string }; Returns: number }
      send_streak_risk_nudges: { Args: { p_today?: string }; Returns: number }
      send_weigh_in_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      streak_for: { Args: { p_user: string; p_week: string }; Returns: number }
      vote_in_poll: { Args: { p_option: string }; Returns: undefined }
      vote_on_proposal: {
        Args: { proposal: string; yes: boolean }
        Returns: string
      }
      waiting_account_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      waiting_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          display_name: string
          has_pending_proposal: boolean
          id: string
        }[]
      }
      wants_notification: {
        Args: { category: string; recipient: string }
        Returns: boolean
      }
      week_start: { Args: { d: string }; Returns: string }
      weekly_awards: { Args: { p_payload: Json; p_week: string }; Returns: Json }
      weekly_body_for: {
        Args: { p_week: string }
        Returns: {
          body_fat_change_pct: number
          body_fat_overall_change_pct: number
          body_fat_pct: number
          display_name: string
          prev_body_fat_pct: number
          prev_waist_cm: number
          prev_weight_kg: number
          user_id: string
          waist_change_cm: number
          waist_cm: number
          waist_overall_change_cm: number
          weight_change_kg: number
          weight_kg: number
          weight_overall_change_kg: number
        }[]
      }
      weekly_live_standings: {
        Args: Record<PropertyKey, never>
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
          body_fat_change_pct: number
          body_fat_overall_change_pct: number
          body_fat_pct: number
          display_name: string
          prev_body_fat_pct: number
          prev_waist_cm: number
          prev_weight_kg: number
          user_id: string
          waist_change_cm: number
          waist_cm: number
          waist_overall_change_cm: number
          weight_change_kg: number
          weight_kg: number
          weight_overall_change_kg: number
        }[]
      }
    }
    Enums: {
      post_kind: 'update' | 'showing_off' | 'checkin' | 'poll' | 'recap'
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
      post_kind: ['update', 'showing_off', 'checkin', 'poll', 'recap'],
      showing_off_category: ['face_skin', 'hair', 'lifestyle_presentation', 'outfit', 'grooming'],
      update_category: ['general', 'workout', 'walking', 'meal', 'personal_best'],
    },
  },
} as const
