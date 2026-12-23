// Generated from Supabase migrations through 20260811000300, with CHECK constraints,
// nullable RPC defaults, and known non-null view projections refined after introspection.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      agenda_checkin_requests: {
        Row: {
          agenda_id: string
          created_at: string
          house_id: string
          id: string
          requested_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: "accepted" | "pending" | "rejected"
          updated_at: string
        }
        Insert: {
          agenda_id: string
          created_at?: string
          house_id: string
          id?: string
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: "accepted" | "pending" | "rejected"
          updated_at?: string
        }
        Update: {
          agenda_id?: string
          created_at?: string
          house_id?: string
          id?: string
          requested_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: "accepted" | "pending" | "rejected"
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_checkin_requests_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_checkin_requests_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_checkin_requests_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_minutes: {
        Row: {
          agenda_id: string
          content: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          draft_content: string
          id: string
          is_public: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          agenda_id: string
          content?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          draft_content?: string
          id?: string
          is_public?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          agenda_id?: string
          content?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          draft_content?: string
          id?: string
          is_public?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenda_minutes_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: true
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_minutes_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: true
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
        ]
      }
      agendas: {
        Row: {
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string
          end_at: string
          id: string
          is_public: boolean
          location: string
          person_in_charge: string
          qr_token_hash: string | null
          recurrence_config: Json | null
          recurrence_parent_id: string | null
          recurrence_sequence: number
          reference_code: string
          slug: string
          start_at: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          end_at: string
          id?: string
          is_public?: boolean
          location: string
          person_in_charge: string
          qr_token_hash?: string | null
          recurrence_config?: Json | null
          recurrence_parent_id?: string | null
          recurrence_sequence?: number
          reference_code: string
          slug: string
          start_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          end_at?: string
          id?: string
          is_public?: boolean
          location?: string
          person_in_charge?: string
          qr_token_hash?: string | null
          recurrence_config?: Json | null
          recurrence_parent_id?: string | null
          recurrence_sequence?: number
          reference_code?: string
          slug?: string
          start_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agendas_recurrence_parent_id_fkey"
            columns: ["recurrence_parent_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agendas_recurrence_parent_id_fkey"
            columns: ["recurrence_parent_id"]
            isOneToOne: false
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          attachment_media_id: string | null
          content: string
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_pinned: boolean
          is_published: boolean
          publish_from: string | null
          publish_until: string | null
          published_at: string | null
          slug: string
          title: string
          updated_at: string
        }
        Insert: {
          attachment_media_id?: string | null
          content: string
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_pinned?: boolean
          is_published?: boolean
          publish_from?: string | null
          publish_until?: string | null
          published_at?: string | null
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          attachment_media_id?: string | null
          content?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_pinned?: boolean
          is_published?: boolean
          publish_from?: string | null
          publish_until?: string | null
          published_at?: string | null
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_attachment_media_id_fkey"
            columns: ["attachment_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_attachment_media_id_fkey"
            columns: ["attachment_media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      aspiration_submission_guards: {
        Row: {
          anonymous_token_hash: string
          aspiration_id: string | null
          id: number
          submitted_at: string
          submitted_on: string
        }
        Insert: {
          anonymous_token_hash: string
          aspiration_id?: string | null
          id?: never
          submitted_at?: string
          submitted_on: string
        }
        Update: {
          anonymous_token_hash?: string
          aspiration_id?: string | null
          id?: never
          submitted_at?: string
          submitted_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "aspiration_submission_guards_aspiration_id_fkey"
            columns: ["aspiration_id"]
            isOneToOne: false
            referencedRelation: "aspirations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aspiration_submission_guards_aspiration_id_fkey"
            columns: ["aspiration_id"]
            isOneToOne: false
            referencedRelation: "public_aspirations"
            referencedColumns: ["id"]
          },
        ]
      }
      aspiration_upload_guards: {
        Row: {
          anonymous_token_hash: string
          aspiration_id: string | null
          attempt_count: number
          created_at: string
          id: string
          ip_hash: string
          reservation_expires_at: string | null
          status: "completed" | "failed" | "reserved"
          submitted_on: string
          updated_at: string
        }
        Insert: {
          anonymous_token_hash: string
          aspiration_id?: string | null
          attempt_count?: number
          created_at?: string
          id?: string
          ip_hash: string
          reservation_expires_at?: string | null
          status?: "completed" | "failed" | "reserved"
          submitted_on: string
          updated_at?: string
        }
        Update: {
          anonymous_token_hash?: string
          aspiration_id?: string | null
          attempt_count?: number
          created_at?: string
          id?: string
          ip_hash?: string
          reservation_expires_at?: string | null
          status?: "completed" | "failed" | "reserved"
          submitted_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aspiration_upload_guards_aspiration_id_fkey"
            columns: ["aspiration_id"]
            isOneToOne: false
            referencedRelation: "aspirations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aspiration_upload_guards_aspiration_id_fkey"
            columns: ["aspiration_id"]
            isOneToOne: false
            referencedRelation: "public_aspirations"
            referencedColumns: ["id"]
          },
        ]
      }
      aspiration_votes: {
        Row: {
          anonymous_token_hash: string
          aspiration_id: string
          created_at: string
          id: string
          updated_at: string
          vote: -1 | 1
        }
        Insert: {
          anonymous_token_hash: string
          aspiration_id: string
          created_at?: string
          id?: string
          updated_at?: string
          vote: -1 | 1
        }
        Update: {
          anonymous_token_hash?: string
          aspiration_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          vote?: -1 | 1
        }
        Relationships: [
          {
            foreignKeyName: "aspiration_votes_aspiration_id_fkey"
            columns: ["aspiration_id"]
            isOneToOne: false
            referencedRelation: "aspirations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aspiration_votes_aspiration_id_fkey"
            columns: ["aspiration_id"]
            isOneToOne: false
            referencedRelation: "public_aspirations"
            referencedColumns: ["id"]
          },
        ]
      }
      aspirations: {
        Row: {
          attachment_media_id: string | null
          content: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_public: boolean
          official_response: string | null
          reporter_house_id: string | null
          reporter_house_number: string | null
          reporter_name: string | null
          responded_at: string | null
          responded_by: string | null
          status: "closed" | "completed" | "new"
          updated_at: string
        }
        Insert: {
          attachment_media_id?: string | null
          content: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_public?: boolean
          official_response?: string | null
          reporter_house_id?: string | null
          reporter_house_number?: string | null
          reporter_name?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: "closed" | "completed" | "new"
          updated_at?: string
        }
        Update: {
          attachment_media_id?: string | null
          content?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_public?: boolean
          official_response?: string | null
          reporter_house_id?: string | null
          reporter_house_number?: string | null
          reporter_name?: string | null
          responded_at?: string | null
          responded_by?: string | null
          status?: "closed" | "completed" | "new"
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "aspirations_attachment_media_id_fkey"
            columns: ["attachment_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aspirations_reporter_house_fk"
            columns: ["reporter_house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aspirations_attachment_media_id_fkey"
            columns: ["attachment_media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          agenda_id: string
          checked_at: string | null
          checked_by: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          house_id: string
          id: string
          note: string | null
          source: "manual" | "qr"
          status: "absent" | "excused" | "present"
          updated_at: string
        }
        Insert: {
          agenda_id: string
          checked_at?: string | null
          checked_by?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          house_id: string
          id?: string
          note?: string | null
          source?: "manual" | "qr"
          status?: "absent" | "excused" | "present"
          updated_at?: string
        }
        Update: {
          agenda_id?: string
          checked_at?: string | null
          checked_by?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          house_id?: string
          id?: string
          note?: string | null
          source?: "manual" | "qr"
          status?: "absent" | "excused" | "present"
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          id: number
          module: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          id?: never
          module: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          id?: never
          module?: string
        }
        Relationships: []
      }
      community_profile: {
        Row: {
          draft_missions: Json | null
          draft_vision: string | null
          missions: Json
          published_at: string
          published_by: string | null
          singleton: boolean
          updated_at: string
          updated_by: string | null
          vision: string
        }
        Insert: {
          draft_missions?: Json | null
          draft_vision?: string | null
          missions?: Json
          published_at?: string
          published_by?: string | null
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
          vision: string
        }
        Update: {
          draft_missions?: Json | null
          draft_vision?: string | null
          missions?: Json
          published_at?: string
          published_by?: string | null
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
          vision?: string
        }
        Relationships: []
      }
      dues_categories: {
        Row: {
          active_from: string
          created_at: string
          default_amount: number
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_active: boolean
          name: string
          type: "monthly_cash" | "waste"
          updated_at: string
        }
        Insert: {
          active_from: string
          created_at?: string
          default_amount: number
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          type: "monthly_cash" | "waste"
          updated_at?: string
        }
        Update: {
          active_from?: string
          created_at?: string
          default_amount?: number
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          type?: "monthly_cash" | "waste"
          updated_at?: string
        }
        Relationships: []
      }
      dues_payments: {
        Row: {
          amount: number
          batch_id: string | null
          category_id: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          house_id: string
          id: string
          note: string | null
          paid_at: string
          payment_method: "cash" | "transfer"
          period: string
          recorded_by: string
          updated_at: string
        }
        Insert: {
          amount: number
          batch_id?: string | null
          category_id: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          house_id: string
          id?: string
          note?: string | null
          paid_at?: string
          payment_method: "cash" | "transfer"
          period: string
          recorded_by: string
          updated_at?: string
        }
        Update: {
          amount?: number
          batch_id?: string | null
          category_id?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          house_id?: string
          id?: string
          note?: string | null
          paid_at?: string
          payment_method?: "cash" | "transfer"
          period?: string
          recorded_by?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dues_payments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "dues_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dues_payments_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      dues_period_rates: {
        Row: {
          amount: number
          category_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          period: string
          updated_at: string
        }
        Insert: {
          amount: number
          category_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          period: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          period?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dues_period_rates_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "dues_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      fund_activities: {
        Row: {
          created_at: string
          created_by: string
          deadline: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          fund_kind: "activity" | "general_public"
          id: string
          is_public: boolean
          payment_config_override: Json | null
          slug: string
          target_amount: number | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          deadline?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          fund_kind?: "activity" | "general_public"
          id?: string
          is_public?: boolean
          payment_config_override?: Json | null
          slug: string
          target_amount?: number | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          deadline?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          fund_kind?: "activity" | "general_public"
          id?: string
          is_public?: boolean
          payment_config_override?: Json | null
          slug?: string
          target_amount?: number | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      fund_transactions: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string
          direction: "income" | "expense"
          fund_activity_id: string
          id: string
          internal_note: string | null
          is_receipt_public: boolean
          public_source_category: string | null
          receipt_media_id: string | null
          transaction_at: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          description: string
          direction: "income" | "expense"
          fund_activity_id: string
          id?: string
          internal_note?: string | null
          is_receipt_public?: boolean
          public_source_category?: string | null
          receipt_media_id?: string | null
          transaction_at?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          direction?: "income" | "expense"
          fund_activity_id?: string
          id?: string
          internal_note?: string | null
          is_receipt_public?: boolean
          public_source_category?: string | null
          receipt_media_id?: string | null
          transaction_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fund_transactions_fund_activity_id_fkey"
            columns: ["fund_activity_id"]
            isOneToOne: false
            referencedRelation: "fund_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fund_transactions_fund_activity_id_fkey"
            columns: ["fund_activity_id"]
            isOneToOne: false
            referencedRelation: "public_fund_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fund_transactions_receipt_media_id_fkey"
            columns: ["receipt_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fund_transactions_receipt_media_id_fkey"
            columns: ["receipt_media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_album_items: {
        Row: {
          album_id: string
          caption: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          id: string
          media_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          album_id: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          media_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          album_id?: string
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          media_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "gallery_album_items_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "gallery_albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_album_items_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "public_gallery_albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_album_items_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_album_items_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      gallery_albums: {
        Row: {
          agenda_id: string | null
          cover_media_id: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string
          id: string
          max_photos: number | null
          published_at: string | null
          slug: string
          title: string
          updated_at: string
          visibility: "draft" | "public"
        }
        Insert: {
          agenda_id?: string | null
          cover_media_id?: string | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          id?: string
          max_photos?: number | null
          published_at?: string | null
          slug: string
          title: string
          updated_at?: string
          visibility?: "draft" | "public"
        }
        Update: {
          agenda_id?: string | null
          cover_media_id?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          id?: string
          max_photos?: number | null
          published_at?: string | null
          slug?: string
          title?: string
          updated_at?: string
          visibility?: "draft" | "public"
        }
        Relationships: [
          {
            foreignKeyName: "gallery_albums_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_albums_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_albums_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_albums_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      history_timeline: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          id: string
          is_public: boolean
          media_id: string | null
          month: number
          sort_order: number
          title: string
          updated_at: string
          year: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description: string
          id?: string
          is_public?: boolean
          media_id?: string | null
          month: number
          sort_order?: number
          title: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string
          id?: string
          is_public?: boolean
          media_id?: string | null
          month?: number
          sort_order?: number
          title?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "history_timeline_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "history_timeline_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      homepage_settings: {
        Row: {
          draft_hero_content: Json | null
          draft_section_order: string[] | null
          draft_section_visibility: Json | null
          hero_content: Json
          published_at: string
          published_by: string | null
          section_order: string[]
          section_visibility: Json
          singleton: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          draft_hero_content?: Json | null
          draft_section_order?: string[] | null
          draft_section_visibility?: Json | null
          hero_content: Json
          published_at?: string
          published_by?: string | null
          section_order: string[]
          section_visibility: Json
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          draft_hero_content?: Json | null
          draft_section_order?: string[] | null
          draft_section_visibility?: Json | null
          hero_content?: Json
          published_at?: string
          published_by?: string | null
          section_order?: string[]
          section_visibility?: Json
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      houses: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          house_number: string
          id: string
          participates_waste_fee: boolean
          status: "inactive" | "occupied" | "rented" | "vacant"
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          house_number: string
          id?: string
          participates_waste_fee?: boolean
          status?: "inactive" | "occupied" | "rented" | "vacant"
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          house_number?: string
          id?: string
          participates_waste_fee?: boolean
          status?: "inactive" | "occupied" | "rented" | "vacant"
          updated_at?: string
        }
        Relationships: []
      }
      legal_documents: {
        Row: {
          content: string
          created_at: string
          document_type: "privacy_policy" | "terms_of_use"
          id: string
          is_published: boolean
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          content: string
          created_at?: string
          document_type: "privacy_policy" | "terms_of_use"
          id?: string
          is_published?: boolean
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          document_type?: "privacy_policy" | "terms_of_use"
          id?: string
          is_published?: boolean
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      media: {
        Row: {
          alt_text: string | null
          anonymous_owner_hash: string | null
          caption: string | null
          deleted_at: string | null
          deleted_by: string | null
          file_size: number
          height: number | null
          id: string
          is_public: boolean
          mime_type: string
          original_filename: string | null
          permanent_delete_prepared_at: string | null
          permanent_delete_prepared_by: string | null
          permanent_delete_token_hash: string | null
          source_file_size: number | null
          source_module: string
          storage_bucket: string
          storage_path: string
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
          variant_paths: Json
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          anonymous_owner_hash?: string | null
          caption?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          file_size: number
          height?: number | null
          id?: string
          is_public?: boolean
          mime_type: string
          original_filename?: string | null
          permanent_delete_prepared_at?: string | null
          permanent_delete_prepared_by?: string | null
          permanent_delete_token_hash?: string | null
          source_file_size?: number | null
          source_module: string
          storage_bucket: string
          storage_path: string
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
          variant_paths?: Json
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          anonymous_owner_hash?: string | null
          caption?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          file_size?: number
          height?: number | null
          id?: string
          is_public?: boolean
          mime_type?: string
          original_filename?: string | null
          permanent_delete_prepared_at?: string | null
          permanent_delete_prepared_by?: string | null
          permanent_delete_token_hash?: string | null
          source_file_size?: number | null
          source_module?: string
          storage_bucket?: string
          storage_path?: string
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
          variant_paths?: Json
          width?: number | null
        }
        Relationships: []
      }
      permissions: {
        Row: {
          created_at: string
          description: string
          id: string
          key: string
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          key: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          key?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
          is_active: boolean
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name: string
          email: string
          id: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      public_change_events: {
        Row: {
          action: string
          entity_id: string | null
          id: number
          module: string
          occurred_at: string
        }
        Insert: {
          action: string
          entity_id?: string | null
          id?: never
          module: string
          occurred_at?: string
        }
        Update: {
          action?: string
          entity_id?: string | null
          id?: never
          module?: string
          occurred_at?: string
        }
        Relationships: []
      }
      resident_households: {
        Row: {
          active_from: string
          active_until: string | null
          children_count: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          emergency_contact: string | null
          family_data: Json
          head_name: string
          house_id: string
          id: string
          is_active: boolean
          spouse_count: number
          spouse_data: Json
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          active_from?: string
          active_until?: string | null
          children_count?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          emergency_contact?: string | null
          family_data?: Json
          head_name: string
          house_id: string
          id?: string
          is_active?: boolean
          spouse_count?: number
          spouse_data?: Json
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          active_from?: string
          active_until?: string | null
          children_count?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          emergency_contact?: string | null
          family_data?: Json
          head_name?: string
          house_id?: string
          id?: string
          is_active?: boolean
          spouse_count?: number
          spouse_data?: Json
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resident_households_house_id_fkey"
            columns: ["house_id"]
            isOneToOne: false
            referencedRelation: "houses"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          permission_id: string
          role_id: string
        }
        Insert: {
          created_at?: string
          permission_id: string
          role_id: string
        }
        Update: {
          created_at?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          key: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          key: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          key?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      system_information: {
        Row: {
          last_update: string
          note: string
          singleton: boolean
          system_name: string
          updated_at: string
          updated_by: string | null
          version: string
        }
        Insert: {
          last_update: string
          note?: string
          singleton?: boolean
          system_name: string
          updated_at?: string
          updated_by?: string | null
          version: string
        }
        Update: {
          last_update?: string
          note?: string
          singleton?: boolean
          system_name?: string
          updated_at?: string
          updated_by?: string | null
          version?: string
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          address: string
          default_bank_va: Json
          default_dana: Json
          default_monthly_cash: number
          default_qris_media_id: string | null
          default_waste_fee: number
          footer_text: string
          logo_media_id: string | null
          maintenance_mode: boolean
          map_config: Json
          singleton: boolean
          social_links: Json
          system_name: string
          tagline: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          address?: string
          default_bank_va?: Json
          default_dana?: Json
          default_monthly_cash?: number
          default_qris_media_id?: string | null
          default_waste_fee?: number
          footer_text?: string
          logo_media_id?: string | null
          maintenance_mode?: boolean
          map_config?: Json
          singleton?: boolean
          social_links?: Json
          system_name: string
          tagline: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string
          default_bank_va?: Json
          default_dana?: Json
          default_monthly_cash?: number
          default_qris_media_id?: string | null
          default_waste_fee?: number
          footer_text?: string
          logo_media_id?: string | null
          maintenance_mode?: boolean
          map_config?: Json
          singleton?: boolean
          social_links?: Json
          system_name?: string
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_default_qris_media_id_fkey"
            columns: ["default_qris_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_settings_default_qris_media_id_fkey"
            columns: ["default_qris_media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_settings_logo_media_id_fkey"
            columns: ["logo_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_settings_logo_media_id_fkey"
            columns: ["logo_media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          role_id: string
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_agenda_minutes: {
        Row: {
          agenda_id: string | null
          content: string | null
          id: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agenda_minutes_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: true
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_minutes_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: true
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
        ]
      }
      public_agendas: {
        Row: {
          created_at: string | null
          description: string | null
          end_at: string | null
          id: string | null
          location: string | null
          person_in_charge: string | null
          recurrence_config: Json | null
          reference_code: string | null
          slug: string | null
          start_at: string | null
          status: string | null
          title: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          end_at?: string | null
          id?: string | null
          location?: string | null
          person_in_charge?: string | null
          recurrence_config?: Json | null
          reference_code?: string | null
          slug?: string | null
          start_at?: string | null
          status?: never
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          end_at?: string | null
          id?: string | null
          location?: string | null
          person_in_charge?: string | null
          recurrence_config?: Json | null
          reference_code?: string | null
          slug?: string | null
          start_at?: string | null
          status?: never
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      public_announcements: {
        Row: {
          attachment_media_id: string | null
          content: string | null
          created_at: string | null
          id: string | null
          is_active: boolean | null
          is_archived: boolean | null
          is_pinned: boolean | null
          publish_from: string | null
          publish_until: string | null
          published_at: string | null
          slug: string | null
          title: string | null
          updated_at: string | null
        }
        Relationships: []
      }
      public_aspirations: {
        Row: {
          attachment_media_id: string | null
          content: string | null
          created_at: string | null
          downvotes: number | null
          id: string | null
          official_response: string | null
          reporter_house_number: string | null
          responded_at: string | null
          status: string | null
          updated_at: string | null
          upvotes: number | null
          vote_score: number | null
        }
        Relationships: []
      }
      public_attendance_summary: {
        Row: {
          absent_houses: number | null
          agenda_id: string | null
          attendance_percentage: number | null
          excused_houses: number | null
          present_houses: number | null
          tracked_houses: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
        ]
      }
      public_community_profile: {
        Row: {
          missions: Json | null
          updated_at: string | null
          vision: string | null
        }
        Insert: {
          missions?: Json | null
          updated_at?: string | null
          vision?: string | null
        }
        Update: {
          missions?: Json | null
          updated_at?: string | null
          vision?: string | null
        }
        Relationships: []
      }
      public_fund_activities: {
        Row: {
          balance: number
          created_at: string
          deadline: string | null
          description: string
          fund_kind: "activity" | "general_public"
          id: string
          payment_config: Json
          slug: string
          target_amount: number | null
          title: string
          total_expense: number
          total_income: number
          updated_at: string
        }
        Relationships: []
      }
      public_fund_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string
          direction: "income" | "expense"
          fund_activity_id: string
          id: string
          public_source_category: string | null
          receipt_media_id: string | null
          transaction_at: string
          updated_at: string
        }
        Relationships: [
          {
            foreignKeyName: "fund_transactions_fund_activity_id_fkey"
            columns: ["fund_activity_id"]
            isOneToOne: false
            referencedRelation: "fund_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fund_transactions_fund_activity_id_fkey"
            columns: ["fund_activity_id"]
            isOneToOne: false
            referencedRelation: "public_fund_activities"
            referencedColumns: ["id"]
          },
        ]
      }
      public_gallery_album_items: {
        Row: {
          album_id: string | null
          alt_text: string | null
          caption: string | null
          created_at: string | null
          id: string | null
          media_id: string | null
          sort_order: number | null
        }
        Relationships: [
          {
            foreignKeyName: "gallery_album_items_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "gallery_albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_album_items_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "public_gallery_albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_album_items_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_album_items_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "public_media"
            referencedColumns: ["id"]
          },
        ]
      }
      public_gallery_albums: {
        Row: {
          agenda_id: string | null
          cover_media_id: string | null
          created_at: string | null
          description: string | null
          id: string | null
          max_photos: number | null
          photo_count: number | null
          published_at: string | null
          slug: string | null
          title: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gallery_albums_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "agendas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gallery_albums_agenda_id_fkey"
            columns: ["agenda_id"]
            isOneToOne: false
            referencedRelation: "public_agendas"
            referencedColumns: ["id"]
          },
        ]
      }
      public_history_timeline: {
        Row: {
          created_at: string | null
          description: string | null
          id: string | null
          media_id: string | null
          month: number | null
          sort_order: number | null
          title: string | null
          updated_at: string | null
          year: number | null
        }
        Relationships: []
      }
      public_homepage_settings: {
        Row: {
          hero_content: Json | null
          published_at: string | null
          section_order: string[] | null
          section_visibility: Json | null
        }
        Insert: {
          hero_content?: Json | null
          published_at?: string | null
          section_order?: string[] | null
          section_visibility?: Json | null
        }
        Update: {
          hero_content?: Json | null
          published_at?: string | null
          section_order?: string[] | null
          section_visibility?: Json | null
        }
        Relationships: []
      }
      public_legal_documents: {
        Row: {
          content: string | null
          document_type: string | null
          title: string | null
          updated_at: string | null
        }
        Insert: {
          content?: string | null
          document_type?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          content?: string | null
          document_type?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      public_media: {
        Row: {
          alt_text: string | null
          caption: string | null
          file_size: number | null
          height: number | null
          id: string | null
          mime_type: string | null
          source_module: string | null
          storage_bucket: string | null
          storage_path: string | null
          updated_at: string | null
          uploaded_at: string | null
          variant_paths: Json | null
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          caption?: string | null
          file_size?: number | null
          height?: number | null
          id?: string | null
          mime_type?: string | null
          source_module?: string | null
          storage_bucket?: string | null
          storage_path?: string | null
          updated_at?: string | null
          uploaded_at?: string | null
          variant_paths?: Json | null
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          caption?: string | null
          file_size?: number | null
          height?: number | null
          id?: string | null
          mime_type?: string | null
          source_module?: string | null
          storage_bucket?: string | null
          storage_path?: string | null
          updated_at?: string | null
          uploaded_at?: string | null
          variant_paths?: Json | null
          width?: number | null
        }
        Relationships: []
      }
      public_statistics: {
        Row: {
          agendas_current_year: number | null
          completed_activities: number | null
          completed_aspirations: number | null
          occupied_houses: number | null
          total_houses: number | null
        }
        Relationships: []
      }
      public_dues_status: {
        Row: {
          cash_policy: string | null
          cash_paid: boolean | null
          cash_total: number | null
          house_number: string | null
          period: string | null
          waste_eligible: boolean | null
          waste_paid: boolean | null
          waste_total: number | null
        }
        Relationships: []
      }
      public_system_information: {
        Row: {
          last_update: string | null
          note: string | null
          system_name: string | null
          updated_at: string | null
          version: string | null
        }
        Insert: {
          last_update?: string | null
          note?: string | null
          system_name?: string | null
          updated_at?: string | null
          version?: string | null
        }
        Update: {
          last_update?: string | null
          note?: string | null
          system_name?: string | null
          updated_at?: string | null
          version?: string | null
        }
        Relationships: []
      }
      public_system_settings: {
        Row: {
          address: string | null
          default_bank_va: Json | null
          default_dana: Json | null
          default_qris_media_id: string | null
          default_qris_storage_bucket: string | null
          default_qris_storage_path: string | null
          footer_text: string | null
          logo_alt_text: string | null
          logo_media_id: string | null
          logo_storage_bucket: string | null
          logo_storage_path: string | null
          maintenance_mode: boolean | null
          map_config: Json | null
          social_links: Json | null
          system_name: string | null
          tagline: string | null
          updated_at: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      access_admin_snapshot: { Args: never; Returns: Json }
      archive_announcements_bulk: {
        Args: { p_announcement_ids: string[] }
        Returns: number
      }
      assert_role_permission_dependencies: {
        Args: { p_role_id: string }
        Returns: undefined
      }
      assert_role_permission_selection: {
        Args: { p_permission_ids: string[] }
        Returns: undefined
      }
      assert_system_settings_media_asset: {
        Args: { p_label: string; p_media_id: string }
        Returns: undefined
      }
      assert_valid_homepage_payload: {
        Args: {
          p_hero_content: Json
          p_missions: Json
          p_section_order: string[]
          p_section_visibility: Json
          p_vision: string
        }
        Returns: undefined
      }
      assert_valid_system_settings_payload: {
        Args: {
          p_address: string
          p_default_bank_va: Json
          p_default_dana: Json
          p_default_monthly_cash: number
          p_default_waste_fee: number
          p_footer_text: string
          p_map_config: Json
          p_social_links: Json
          p_system_name: string
          p_tagline: string
        }
        Returns: undefined
      }
      assign_staff_role: {
        Args: { p_role_id: string; p_user_id: string }
        Returns: {
          assigned_by: string | null
          created_at: string
          role_id: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_roles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      can_read_media_object: {
        Args: { p_bucket_id: string; p_object_name: string }
        Returns: boolean
      }
      cast_aspiration_vote: {
        Args: {
          p_anonymous_token: string
          p_aspiration_id: string
          p_vote: number
        }
        Returns: number
      }
      cleanup_public_change_events: {
        Args: { p_batch_limit?: number; p_retain?: string }
        Returns: number
      }
      correct_dues_payment: {
        Args: { p_payment_id: string }
        Returns: {
          amount: number
          batch_id: string | null
          category_id: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          house_id: string
          id: string
          note: string | null
          paid_at: string
          payment_method: string
          period: string
          recorded_by: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "dues_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dashboard_global_search: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          entity_id: string
          module: string
          occurred_at: string
          path: string
          subtitle: string
          title: string
        }[]
      }
      dashboard_notifications: {
        Args: { p_limit?: number }
        Returns: {
          created_at: string
          message: string
          module: string
          notification_id: string
          path: string
          title: string
        }[]
      }
      dashboard_overview: { Args: never; Returns: Json }
      delete_access_role: { Args: { p_role_id: string }; Returns: undefined }
      delete_system_information: { Args: never; Returns: undefined }
      discard_homepage_draft: { Args: never; Returns: undefined }
      ensure_general_public_fund: { Args: never; Returns: string }
      fail_aspiration_upload: {
        Args: { p_reservation_id: string }
        Returns: Json
      }
      finalize_aspiration_upload: {
        Args: {
          p_anonymous_token: string
          p_attachment_media_id?: string
          p_content: string
          p_honeypot?: string
          p_reservation_id: string
        }
        Returns: string
      }
      finalize_aspiration_upload_with_reporter: {
        Args: {
          p_anonymous_token: string
          p_attachment_media_id?: string
          p_content: string
          p_honeypot?: string
          p_reporter_house_number: string
          p_reservation_id: string
        }
        Returns: string
      }
      finalize_permanent_delete_media: {
        Args: {
          p_cleanup_token: string
          p_confirmation: string
          p_entity_id: string
        }
        Returns: Json
      }
      generate_agenda_reference_code: {
        Args: {
          p_category: string
          p_exclude_agenda_id?: string
          p_start_at: string
        }
        Returns: string
      }
      has_permission: { Args: { permission_key: string }; Returns: boolean }
      import_resident_houses: { Args: { p_rows: Json }; Returns: Json }
      is_active_account: { Args: never; Returns: boolean }
      is_dashboard_session_current: { Args: never; Returns: boolean }
      is_media_publicly_referenced: {
        Args: { p_media_id: string }
        Returns: boolean
      }
      is_registered_media_object: {
        Args: { p_bucket_id: string; p_object_name: string }
        Returns: boolean
      }
      is_superadmin: { Args: never; Returns: boolean }
      issue_agenda_qr_token: { Args: { p_agenda_id: string }; Returns: string }
      list_agenda_attendance_directory: {
        Args: { p_agenda_id: string }
        Returns: {
          attendance_id: string
          attendance_note: string
          attendance_source: string
          attendance_status: string
          checked_at: string
          head_name: string
          house_id: string
          house_number: string
        }[]
      }
      list_agenda_checkin_requests: {
        Args: { p_agenda_id: string }
        Returns: {
          head_name: string
          house_id: string
          house_number: string
          request_id: string
          request_status: string
          requested_at: string
        }[]
      }
      list_aspirations_admin: {
        Args: never
        Returns: {
          attachment_media_id: string
          content: string
          created_at: string
          downvotes: number
          id: string
          is_public: boolean
          official_response: string
          reporter_house_number: string
          reporter_name: string
          responded_at: string
          status: string
          updated_at: string
          upvotes: number
          vote_score: number
        }[]
      }
      list_audit_logs_admin: {
        Args: {
          p_action?: string
          p_limit?: number
          p_module?: string
          p_offset?: number
          p_search?: string
        }
        Returns: {
          action: string
          actor_display_name: string
          actor_email: string
          actor_user_id: string
          after_data: Json
          before_data: Json
          created_at: string
          entity_id: string
          id: number
          module: string
        }[]
      }
      combined_dues_exemptions: { Args: never; Returns: string[] | null }
      start_combined_dues: { Args: {p_amount:number; p_exempt:string[]; p_accept_advances:boolean}; Returns: undefined }
      list_dues_house_directory: {
        Args: never
        Returns: {
          head_name: string
          house_id: string
          house_number: string
          participates_waste_fee: boolean
          status: string
          whatsapp: string
        }[]
      }
      list_gallery_agenda_options: {
        Args: never
        Returns: {
          id: string
          start_at: string
          title: string
        }[]
      }
      list_media_library: {
        Args: never
        Returns: {
          alt_text: string
          caption: string
          file_size: number
          height: number
          id: string
          is_public: boolean
          mime_type: string
          original_filename: string
          reference_count: number
          source_file_size: number
          source_module: string
          storage_bucket: string
          storage_path: string
          updated_at: string
          uploaded_at: string
          uploaded_by: string
          variant_paths: Json
          width: number
        }[]
      }
      list_settings_media_choices: {
        Args: never
        Returns: {
          alt_text: string
          caption: string
          id: string
          mime_type: string
          storage_bucket: string
          storage_path: string
        }[]
      }
      list_trash_items: {
        Args: { p_limit?: number; p_module?: string; p_offset?: number }
        Returns: {
          deleted_at: string
          deleted_by: string
          entity_id: string
          label: string
          module: string
          table_name: string
        }[]
      }
      list_trash_items_admin: {
        Args: { p_limit?: number; p_module?: string; p_offset?: number }
        Returns: {
          deleted_at: string
          deleted_by: string
          deleted_by_email: string
          deleted_by_name: string
          entity_id: string
          label: string
          module: string
          table_name: string
        }[]
      }
      media_reference_count: { Args: { p_media_id: string }; Returns: number }
      media_source_permission: {
        Args: { p_operation?: string; p_source_module: string }
        Returns: boolean
      }
      moderate_aspiration: {
        Args: {
          p_aspiration_id: string
          p_is_public: boolean
          p_official_response?: string | null
          p_status: string
        }
        Returns: {
          attachment_media_id: string | null
          content: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_public: boolean
          official_response: string | null
          responded_at: string | null
          responded_by: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "aspirations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_access_context: { Args: never; Returns: Json }
      permanently_delete_trash_item: {
        Args: {
          p_confirmation: string
          p_entity_id: string
          p_table_name: string
        }
        Returns: Json
      }
      prepare_permanent_delete_media: {
        Args: { p_confirmation: string; p_entity_id: string }
        Returns: Json
      }
      public_homepage_statistics: {
        Args: never
        Returns: {
          agendas_this_year: number
          completed_activities: number
          completed_aspirations: number
          occupied_houses: number
          total_houses: number
        }[]
      }
      publish_agenda_minutes: {
        Args: { p_agenda_id: string; p_content: string; p_is_public: boolean }
        Returns: {
          agenda_id: string
          content: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          draft_content: string
          id: string
          is_public: boolean
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "agenda_minutes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_homepage_draft: { Args: never; Returns: Json }
      record_dues_payments: {
        Args: {
          p_category_id: string
          p_house_id: string
          p_note?: string | null
          p_paid_at: string
          p_payment_method: string
          p_periods: string[]
        }
        Returns: {
          amount: number
          batch_id: string | null
          category_id: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          house_id: string
          id: string
          note: string | null
          paid_at: string
          payment_method: string
          period: string
          recorded_by: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "dues_payments"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      record_dues_payments_bulk: {
        Args: {
          p_category_id: string
          p_house_ids: string[]
          p_note?: string | null
          p_paid_at: string
          p_payment_method: string
          p_period: string
        }
        Returns: number
      }
      register_media_asset: {
        Args: {
          p_alt_text: string
          p_caption: string
          p_file_size: number
          p_height: number
          p_is_public?: boolean
          p_original_filename: string
          p_source_file_size: number
          p_source_module: string
          p_storage_bucket: string
          p_variant_paths: Json
          p_width: number
        }
        Returns: {
          alt_text: string | null
          anonymous_owner_hash: string | null
          caption: string | null
          deleted_at: string | null
          deleted_by: string | null
          file_size: number
          height: number | null
          id: string
          is_public: boolean
          mime_type: string
          original_filename: string | null
          permanent_delete_prepared_at: string | null
          permanent_delete_prepared_by: string | null
          permanent_delete_token_hash: string | null
          source_file_size: number | null
          source_module: string
          storage_bucket: string
          storage_path: string
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
          variant_paths: Json
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "media"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reorder_history_timeline: {
        Args: { p_item_ids: string[] }
        Returns: undefined
      }
      required_role_permission_keys: {
        Args: { p_permission_key: string }
        Returns: {
          required_key: string
        }[]
      }
      reserve_aspiration_upload: {
        Args: { p_anonymous_token: string; p_ip_hash: string }
        Returns: Json
      }
      restore_trash_item: {
        Args: { p_entity_id: string; p_table_name: string }
        Returns: Json
      }
      review_agenda_checkin_request: {
        Args: { p_accept: boolean; p_request_id: string }
        Returns: undefined
      }
      revoke_staff_role: {
        Args: { p_role_id: string; p_user_id: string }
        Returns: undefined
      }
      safe_public_bank: { Args: { p_config: Json }; Returns: Json }
      safe_public_dana: { Args: { p_config: Json }; Returns: Json }
      safe_public_media_id: {
        Args: { p_candidate: string; p_fallback: string }
        Returns: string
      }
      save_access_role: {
        Args: {
          p_description: string
          p_key: string
          p_name: string
          p_permission_ids?: string[] | null
          p_role_id: string | null
        }
        Returns: Json
      }
      save_agenda: {
        Args: {
          p_agenda_id: string
          p_category: string
          p_description: string
          p_end_at: string
          p_is_public: boolean
          p_location: string
          p_person_in_charge: string
          p_recurrence_config: Json
          p_slug: string
          p_start_at: string
          p_title: string
        }
        Returns: {
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string
          end_at: string
          id: string
          is_public: boolean
          location: string
          person_in_charge: string
          qr_token_hash: string | null
          recurrence_config: Json | null
          recurrence_parent_id: string | null
          recurrence_sequence: number
          reference_code: string
          slug: string
          start_at: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agendas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_agenda_attendance_bulk: {
        Args: { p_agenda_id: string; p_records: Json }
        Returns: number
      }
      save_agenda_minutes_draft: {
        Args: { p_agenda_id: string; p_draft_content: string }
        Returns: {
          agenda_id: string
          content: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          draft_content: string
          id: string
          is_public: boolean
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "agenda_minutes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_announcement: {
        Args: {
          p_announcement_id?: string
          p_attachment_media_id?: string
          p_content: string
          p_is_pinned?: boolean
          p_is_published?: boolean
          p_publish_from?: string
          p_publish_until?: string
          p_slug: string
          p_title: string
        }
        Returns: {
          attachment_media_id: string | null
          content: string
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_pinned: boolean
          is_published: boolean
          publish_from: string | null
          publish_until: string | null
          published_at: string | null
          slug: string
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "announcements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_fund_activity: {
        Args: {
          p_activity_id?: string | null
          p_deadline?: string | null
          p_description?: string
          p_is_public?: boolean
          p_payment_config_override?: Json | null
          p_slug: string
          p_target_amount?: number | null
          p_title: string
        }
        Returns: {
          created_at: string
          created_by: string
          deadline: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          fund_kind: string
          id: string
          is_public: boolean
          payment_config_override: Json | null
          slug: string
          target_amount: number | null
          title: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "fund_activities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_fund_transaction: {
        Args: {
          p_activity_id: string
          p_amount: number
          p_description: string
          p_direction: string
          p_internal_note?: string | null
          p_is_receipt_public?: boolean
          p_public_source_category?: string | null
          p_receipt_media_id?: string | null
          p_transaction_at?: string
          p_transaction_id?: string | null
        }
        Returns: {
          amount: number
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string
          direction: string
          fund_activity_id: string
          id: string
          internal_note: string | null
          is_receipt_public: boolean
          public_source_category: string | null
          receipt_media_id: string | null
          transaction_at: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "fund_transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_gallery_album: {
        Args: {
          p_agenda_id: string
          p_album_id: string
          p_cover_media_id: string
          p_description: string
          p_items: Json
          p_max_photos: number
          p_slug: string
          p_title: string
          p_visibility: string
        }
        Returns: {
          agenda_id: string | null
          cover_media_id: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          deleted_by: string | null
          description: string
          id: string
          max_photos: number | null
          published_at: string | null
          slug: string
          title: string
          updated_at: string
          visibility: string
        }
        SetofOptions: {
          from: "*"
          to: "gallery_albums"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_history_timeline_item: {
        Args: {
          p_description: string
          p_is_public: boolean
          p_item_id: string
          p_media_id: string
          p_month: number
          p_sort_order: number
          p_title: string
          p_year: number
        }
        Returns: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          description: string
          id: string
          is_public: boolean
          media_id: string | null
          month: number
          sort_order: number
          title: string
          updated_at: string
          year: number
        }
        SetofOptions: {
          from: "*"
          to: "history_timeline"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_homepage_draft: {
        Args: {
          p_hero_content: Json
          p_missions: Json
          p_section_order: string[]
          p_section_visibility: Json
          p_vision: string
        }
        Returns: Json
      }
      save_resident_house: {
        Args: {
          p_active_from?: string
          p_children_count?: number
          p_emergency_contact?: string
          p_family_data?: Json
          p_head_name?: string
          p_house_id?: string
          p_house_number: string
          p_household_id?: string
          p_participates_waste_fee: boolean
          p_record_replacement?: boolean
          p_spouse_count?: number
          p_spouse_data?: Json
          p_status: string
          p_whatsapp?: string
        }
        Returns: Json
      }
      save_system_information: {
        Args: {
          p_last_update: string
          p_note: string
          p_system_name: string
          p_version: string
        }
        Returns: {
          last_update: string
          note: string
          singleton: boolean
          system_name: string
          updated_at: string
          updated_by: string | null
          version: string
        }
        SetofOptions: {
          from: "*"
          to: "system_information"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_system_settings: {
        Args: {
          p_address: string
          p_default_bank_va: Json
          p_default_dana: Json
          p_default_monthly_cash: number
          p_default_qris_media_id: string
          p_default_waste_fee: number
          p_footer_text: string
          p_logo_media_id: string
          p_maintenance_mode: boolean
          p_map_config: Json
          p_social_links: Json
          p_system_name: string
          p_tagline: string
        }
        Returns: {
          address: string
          default_bank_va: Json
          default_dana: Json
          default_monthly_cash: number
          default_qris_media_id: string | null
          default_waste_fee: number
          footer_text: string
          logo_media_id: string | null
          maintenance_mode: boolean
          map_config: Json
          singleton: boolean
          social_links: Json
          system_name: string
          tagline: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "system_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_dues_period_rate: {
        Args: { p_amount: number; p_category_id: string; p_period: string }
        Returns: {
          amount: number
          category_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          period: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "dues_period_rates"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_gallery_albums_visibility_bulk: {
        Args: { p_album_ids: string[]; p_visibility: string }
        Returns: number
      }
      set_staff_account_active: {
        Args: { p_is_active: boolean; p_user_id: string }
        Returns: {
          created_at: string
          display_name: string
          email: string
          id: string
          is_active: boolean
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_staff_roles: {
        Args: { p_role_ids: string[]; p_user_id: string }
        Returns: Json
      }
      soft_delete_agenda: { Args: { p_agenda_id: string }; Returns: undefined }
      soft_delete_announcement: {
        Args: { p_announcement_id: string }
        Returns: undefined
      }
      soft_delete_aspiration: {
        Args: { p_aspiration_id: string }
        Returns: undefined
      }
      soft_delete_fund_activity: {
        Args: { p_activity_id: string }
        Returns: undefined
      }
      soft_delete_fund_transaction: {
        Args: { p_transaction_id: string }
        Returns: undefined
      }
      soft_delete_gallery_album: {
        Args: { p_album_id: string }
        Returns: undefined
      }
      soft_delete_history_timeline_item: {
        Args: { p_item_id: string }
        Returns: undefined
      }
      soft_delete_media_asset: {
        Args: { p_media_id: string }
        Returns: undefined
      }
      soft_delete_resident_house: {
        Args: { p_house_id: string }
        Returns: undefined
      }
      submit_agenda_checkin_request: {
        Args: {
          p_agenda_slug: string
          p_honeypot?: string
          p_house_number: string
          p_qr_token: string
        }
        Returns: string
      }
      submit_aspiration: {
        Args: {
          p_anonymous_token: string
          p_attachment_media_id?: string
          p_content: string
          p_honeypot?: string
        }
        Returns: string
      }
      transfer_fund_balance: {
        Args: {
          p_amount: number
          p_destination_activity_id: string | null
          p_note?: string | null
          p_source_activity_id: string
          p_transaction_at?: string
        }
        Returns: Json
      }
      update_media_metadata: {
        Args: {
          p_alt_text: string
          p_caption: string
          p_is_public: boolean
          p_media_id: string
        }
        Returns: {
          alt_text: string | null
          anonymous_owner_hash: string | null
          caption: string | null
          deleted_at: string | null
          deleted_by: string | null
          file_size: number
          height: number | null
          id: string
          is_public: boolean
          mime_type: string
          original_filename: string | null
          permanent_delete_prepared_at: string | null
          permanent_delete_prepared_by: string | null
          permanent_delete_token_hash: string | null
          source_file_size: number | null
          source_module: string
          storage_bucket: string
          storage_path: string
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
          variant_paths: Json
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "media"
          isOneToOne: true
          isSetofReturn: false
        }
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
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
