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
      access_entitlements: {
        Row: {
          created_at: string
          enrolment_id: string
          expires_at: string | null
          starts_at: string
          status: Database["public"]["Enums"]["entitlement_state"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enrolment_id: string
          expires_at?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["entitlement_state"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          enrolment_id?: string
          expires_at?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["entitlement_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_entitlements_enrolment_id_fkey"
            columns: ["enrolment_id"]
            isOneToOne: true
            referencedRelation: "enrolments"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          programme_id: string | null
          author_id: string | null
          body: string
          cohort_id: string | null
          created_at: string
          id: string
          publishes_at: string | null
          status: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          programme_id?: string | null
          author_id?: string | null
          body: string
          cohort_id?: string | null
          created_at?: string
          id?: string
          publishes_at?: string | null
          status?: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
        }
        Update: {
          programme_id?: string | null
          author_id?: string | null
          body?: string
          cohort_id?: string | null
          created_at?: string
          id?: string
          publishes_at?: string | null
          status?: Database["public"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcements_cohort_id_fkey"
            columns: ["cohort_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          due_at: string | null
          time_limit_minutes: number | null
          course_id: string
          created_at: string
          id: string
          instructions: string
          lesson_id: string
          max_attempts: number | null
          pass_percent: number
          status: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          due_at?: string | null
          time_limit_minutes?: number | null
          course_id: string
          created_at?: string
          id?: string
          instructions?: string
          lesson_id: string
          max_attempts?: number | null
          pass_percent?: number
          status?: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
        }
        Update: {
          due_at?: string | null
          time_limit_minutes?: number | null
          course_id?: string
          created_at?: string
          id?: string
          instructions?: string
          lesson_id?: string
          max_attempts?: number | null
          pass_percent?: number
          status?: Database["public"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_lesson_id_course_id_fkey"
            columns: ["lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      assignment_submissions: {
        Row: {
          resubmit_until: string | null
          resubmit_feedback: string | null
          assignment_id: string
          attempt_number: number
          course_id: string
          created_at: string
          enrolment_id: string
          id: string
          notes: string
          status: Database["public"]["Enums"]["work_state"]
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          resubmit_until?: string | null
          resubmit_feedback?: string | null
          assignment_id: string
          attempt_number: number
          course_id: string
          created_at?: string
          enrolment_id: string
          id?: string
          notes?: string
          status?: Database["public"]["Enums"]["work_state"]
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          resubmit_until?: string | null
          resubmit_feedback?: string | null
          assignment_id?: string
          attempt_number?: number
          course_id?: string
          created_at?: string
          enrolment_id?: string
          id?: string
          notes?: string
          status?: Database["public"]["Enums"]["work_state"]
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignment_submissions_assignment_id_course_id_fkey"
            columns: ["assignment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "assignment_submissions_enrolment_id_course_id_fkey"
            columns: ["enrolment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      assignments: {
        Row: {
          due_at: string | null
          rubric: string
          allow_zip: boolean
          course_id: string
          created_at: string
          id: string
          instructions: string
          lesson_id: string
          status: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          due_at?: string | null
          rubric?: string
          allow_zip?: boolean
          course_id: string
          created_at?: string
          id?: string
          instructions: string
          lesson_id: string
          status?: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
        }
        Update: {
          due_at?: string | null
          rubric?: string
          allow_zip?: boolean
          course_id?: string
          created_at?: string
          id?: string
          instructions?: string
          lesson_id?: string
          status?: Database["public"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_lesson_id_course_id_fkey"
            columns: ["lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          completed_at: string | null
          certificate_heading: string
          signatory: string | null
          signature_png: string | null
          signatory_title: string | null
          programme_id: string | null
          supersedes: string | null
          course_title: string
          enrolment_id: string
          id: string
          issued_at: string
          recipient_name: string
          revoked_at: string | null
          verification_code: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          certificate_heading?: string
          signatory?: string | null
          signature_png?: string | null
          signatory_title?: string | null
          programme_id?: string | null
          supersedes?: string | null
          course_title: string
          enrolment_id: string
          id?: string
          issued_at?: string
          recipient_name: string
          revoked_at?: string | null
          verification_code?: string
        }
        Update: {
          completed_at?: string | null
          certificate_heading?: string
          signatory?: string | null
          signature_png?: string | null
          signatory_title?: string | null
          programme_id?: string | null
          supersedes?: string | null
          course_title?: string
          enrolment_id?: string
          id?: string
          issued_at?: string
          recipient_name?: string
          revoked_at?: string | null
          verification_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_supersedes_fkey"
            columns: ["supersedes"]
            isOneToOne: false
            referencedRelation: "certificates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_enrolment_id_fkey"
            columns: ["enrolment_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_discounts: {
        Row: {
          active: boolean
          code: string
          offering_id: string
          percent_off: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          offering_id: string
          percent_off: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          offering_id?: string
          percent_off?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_discounts_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "offerings"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_email_queue: {
        Row: {
          attempted_at: string | null
          attempts: number
          created_at: string
          order_id: string
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string | null
          attempts?: number
          created_at?: string
          order_id: string
          sent_at?: string | null
        }
        Update: {
          attempted_at?: string | null
          attempts?: number
          created_at?: string
          order_id?: string
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_email_queue_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "checkout_orders"
            referencedColumns: ["order_id"]
          },
        ]
      }
      checkout_orders: {
        Row: {
          accepted_at: string
          access_days: number | null
          checkout_state: string
          cohort_id: string | null
          course_title: string
          discount_code: string | null
          dispute_status: string | null
          expires_at: string
          guest_digest: string | null
          learner_name: string
          manual_approval: boolean
          observation: number
          order_id: string
          policy_version: string
          programme_id: string
          programme_title: string
          receipt_url: string | null
          refunded_minor: number
          registered_email: string
          review_required: boolean
          stripe_session_id: string | null
          subtotal_minor: number
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          access_days?: number | null
          checkout_state?: string
          cohort_id?: string | null
          course_title: string
          discount_code?: string | null
          dispute_status?: string | null
          expires_at: string
          guest_digest?: string | null
          learner_name: string
          manual_approval: boolean
          observation?: number
          order_id: string
          policy_version: string
          programme_id: string
          programme_title: string
          receipt_url?: string | null
          refunded_minor?: number
          registered_email: string
          review_required?: boolean
          stripe_session_id?: string | null
          subtotal_minor: number
          whatsapp?: string | null
        }
        Update: {
          accepted_at?: string
          access_days?: number | null
          checkout_state?: string
          cohort_id?: string | null
          course_title?: string
          discount_code?: string | null
          dispute_status?: string | null
          expires_at?: string
          guest_digest?: string | null
          learner_name?: string
          manual_approval?: boolean
          observation?: number
          order_id?: string
          policy_version?: string
          programme_id?: string
          programme_title?: string
          receipt_url?: string | null
          refunded_minor?: number
          registered_email?: string
          review_required?: boolean
          stripe_session_id?: string | null
          subtotal_minor?: number
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_orders_cohort_id_fkey"
            columns: ["cohort_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_orders_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["id"]
          },
        ]
      }
      cohort_assignment_deadlines: {
        Row: {
          assignment_id: string
          cohort_id: string
          course_id: string
          due_at: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          cohort_id: string
          course_id: string
          due_at: string
        }
        Update: {
          assignment_id?: string
          cohort_id?: string
          course_id?: string
          due_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cohort_assignment_deadlines_assignment_id_course_id_fkey"
            columns: ["assignment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "cohort_assignment_deadlines_cohort_id_course_id_fkey"
            columns: ["cohort_id", "course_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      cohort_instructors: {
        Row: {
          cohort_id: string
          created_at: string
          instructor_id: string
        }
        ComputedFields: never
        Insert: {
          cohort_id: string
          created_at?: string
          instructor_id: string
        }
        Update: {
          cohort_id?: string
          created_at?: string
          instructor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cohort_instructors_cohort_id_fkey"
            columns: ["cohort_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cohort_instructors_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cohort_lesson_releases: {
        Row: {
          cohort_id: string
          course_id: string
          created_at: string
          lesson_id: string
          offset_days: number | null
          releases_at: string | null
          rule: Database["public"]["Enums"]["release_kind"]
          unlocked_at: string | null
        }
        ComputedFields: never
        Insert: {
          cohort_id: string
          course_id: string
          created_at?: string
          lesson_id: string
          offset_days?: number | null
          releases_at?: string | null
          rule?: Database["public"]["Enums"]["release_kind"]
          unlocked_at?: string | null
        }
        Update: {
          cohort_id?: string
          course_id?: string
          created_at?: string
          lesson_id?: string
          offset_days?: number | null
          releases_at?: string | null
          rule?: Database["public"]["Enums"]["release_kind"]
          unlocked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cohort_lesson_releases_cohort_id_course_id_fkey"
            columns: ["cohort_id", "course_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "cohort_lesson_releases_lesson_id_course_id_fkey"
            columns: ["lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      cohort_schedule_items: {
        Row: {
          has_attendee_link: boolean | null
          description: string
          instructor_id: string | null
          join_enabled: boolean
          cancelled_at: string | null
          cohort_id: string
          created_at: string
          ends_at: string | null
          id: string
          join_url: string | null
          kind: string
          lesson_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          has_attendee_link?: never
          description?: string
          instructor_id?: string | null
          join_enabled?: boolean
          cancelled_at?: string | null
          cohort_id: string
          created_at?: string
          ends_at?: string | null
          id?: string
          join_url?: string | null
          kind?: string
          lesson_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
        }
        Update: {
          has_attendee_link?: never
          description?: string
          instructor_id?: string | null
          join_enabled?: boolean
          cancelled_at?: string | null
          cohort_id?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          join_url?: string | null
          kind?: string
          lesson_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cohort_schedule_items_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cohort_schedule_items_cohort_id_fkey"
            columns: ["cohort_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cohort_schedule_items_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      cohorts: {
        Row: {
          course_id: string
          created_at: string
          ends_at: string | null
          id: string
          mode: Database["public"]["Enums"]["learning_mode"] | null
          name: string
          offering_id: string
          starts_at: string
          status: Database["public"]["Enums"]["publication_state"]
          time_zone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          ends_at?: string | null
          id?: string
          mode?: never
          name: string
          offering_id: string
          starts_at: string
          status?: Database["public"]["Enums"]["publication_state"]
          time_zone?: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          mode?: never
          name?: string
          offering_id?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["publication_state"]
          time_zone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cohorts_offering_id_course_id_mode_fkey"
            columns: ["offering_id", "course_id", "mode"]
            isOneToOne: false
            referencedRelation: "offerings"
            referencedColumns: ["id", "course_id", "mode"]
          },
        ]
      }
      course_instructors: {
        Row: {
          course_id: string
          instructor_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          instructor_id: string
        }
        Update: {
          course_id?: string
          instructor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_instructors_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_instructors_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_prerequisites: {
        Row: {
          course_id: string
          required_course_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          required_course_id: string
        }
        Update: {
          course_id?: string
          required_course_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_prerequisites_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_prerequisites_required_course_id_fkey"
            columns: ["required_course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_prices: {
        Row: {
          active: boolean
          amount_minor: number
          created_at: string
          currency: string
          id: string
          offering_id: string
          provider_price_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_minor: number
          created_at?: string
          currency: string
          id?: string
          offering_id: string
          provider_price_id?: string | null
        }
        Update: {
          active?: boolean
          amount_minor?: number
          created_at?: string
          currency?: string
          id?: string
          offering_id?: string
          provider_price_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_prices_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "offerings"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          created_at: string
          id: string
          slug: string
          status: Database["public"]["Enums"]["publication_state"]
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          slug: string
          status?: Database["public"]["Enums"]["publication_state"]
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          slug?: string
          status?: Database["public"]["Enums"]["publication_state"]
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_delivery_logs: {
        Row: {
          attempt_count: number
          created_at: string
          id: string
          idempotency_key: string
          last_error_code: string | null
          notification_id: string | null
          provider_message_id: string | null
          recipient_id: string | null
          status: Database["public"]["Enums"]["delivery_state"]
          template: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          created_at?: string
          id?: string
          idempotency_key: string
          last_error_code?: string | null
          notification_id?: string | null
          provider_message_id?: string | null
          recipient_id?: string | null
          status?: Database["public"]["Enums"]["delivery_state"]
          template: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          id?: string
          idempotency_key?: string
          last_error_code?: string | null
          notification_id?: string | null
          provider_message_id?: string | null
          recipient_id?: string | null
          status?: Database["public"]["Enums"]["delivery_state"]
          template?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_delivery_logs_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_delivery_logs_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrolments: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          cohort_id: string | null
          course_id: string
          created_at: string
          id: string
          manual_approval_required: boolean
          mode: Database["public"]["Enums"]["learning_mode"]
          offering_id: string
          order_id: string | null
          status: Database["public"]["Enums"]["enrolment_state"]
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          cohort_id?: string | null
          course_id: string
          created_at?: string
          id?: string
          manual_approval_required?: boolean
          mode: Database["public"]["Enums"]["learning_mode"]
          offering_id: string
          order_id?: string | null
          status?: Database["public"]["Enums"]["enrolment_state"]
          student_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          cohort_id?: string | null
          course_id?: string
          created_at?: string
          id?: string
          manual_approval_required?: boolean
          mode?: Database["public"]["Enums"]["learning_mode"]
          offering_id?: string
          order_id?: string | null
          status?: Database["public"]["Enums"]["enrolment_state"]
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrolments_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrolments_cohort_id_offering_id_course_id_fkey"
            columns: ["cohort_id", "offering_id", "course_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id", "offering_id", "course_id"]
          },
          {
            foreignKeyName: "enrolments_offering_id_course_id_mode_fkey"
            columns: ["offering_id", "course_id", "mode"]
            isOneToOne: false
            referencedRelation: "offerings"
            referencedColumns: ["id", "course_id", "mode"]
          },
          {
            foreignKeyName: "enrolments_order_id_student_id_offering_id_fkey"
            columns: ["order_id", "student_id", "offering_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id", "student_id", "offering_id"]
          },
          {
            foreignKeyName: "enrolments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grades: {
        Row: {
          feedback: string
          graded_at: string
          graded_by: string | null
          id: string
          published_at: string | null
          quiz_attempt_id: string | null
          score_percent: number
          submission_id: string | null
        }
        ComputedFields: never
        Insert: {
          feedback?: string
          graded_at?: string
          graded_by?: string | null
          id?: string
          published_at?: string | null
          quiz_attempt_id?: string | null
          score_percent: number
          submission_id?: string | null
        }
        Update: {
          feedback?: string
          graded_at?: string
          graded_by?: string | null
          id?: string
          published_at?: string | null
          quiz_attempt_id?: string | null
          score_percent?: number
          submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grades_graded_by_fkey"
            columns: ["graded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_quiz_attempt_id_fkey"
            columns: ["quiz_attempt_id"]
            isOneToOne: true
            referencedRelation: "quiz_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: true
            referencedRelation: "assignment_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          enrolment_id: string
          expires_at: string
          id: string
          revoked_at: string | null
          token_digest: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          enrolment_id: string
          expires_at: string
          id?: string
          revoked_at?: string | null
          token_digest: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          enrolment_id?: string
          expires_at?: string
          id?: string
          revoked_at?: string | null
          token_digest?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_enrolment_id_fkey"
            columns: ["enrolment_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_resources: {
        Row: {
          assignment_id: string | null
          category: string
          description: string
          scope: string
          cohort_id: string | null
          programme_id: string | null
          created_at: string
          id: string
          lesson_id: string
          object_key: string
          status: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          description?: string
          scope?: string
          cohort_id?: string | null
          programme_id?: string | null
          created_at?: string
          id?: string
          lesson_id: string
          object_key: string
          status?: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          description?: string
          scope?: string
          cohort_id?: string | null
          programme_id?: string | null
          created_at?: string
          id?: string
          lesson_id?: string
          object_key?: string
          status?: Database["public"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_resources_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resources_cohort_id_fkey"
            columns: ["cohort_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resources_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_resources_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_media: {
        Row: {
          lesson_id: string
          mime_type: string
          object_key: string
        }
        ComputedFields: never
        Insert: {
          lesson_id: string
          mime_type: string
          object_key: string
        }
        Update: {
          lesson_id?: string
          mime_type?: string
          object_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_media_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_prerequisites: {
        Row: {
          course_id: string
          lesson_id: string
          required_lesson_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          lesson_id: string
          required_lesson_id: string
        }
        Update: {
          course_id?: string
          lesson_id?: string
          required_lesson_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_prerequisites_lesson_id_course_id_fkey"
            columns: ["lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "lesson_prerequisites_required_lesson_id_course_id_fkey"
            columns: ["required_lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      lesson_videos: {
        Row: {
          lesson_id: string
          position: number
          video_asset_id: string
        }
        ComputedFields: never
        Insert: {
          lesson_id: string
          position: number
          video_asset_id: string
        }
        Update: {
          lesson_id?: string
          position?: number
          video_asset_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_videos_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_videos_video_asset_id_fkey"
            columns: ["video_asset_id"]
            isOneToOne: false
            referencedRelation: "video_assets"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          body: string
          course_id: string
          created_at: string
          duration_minutes: number | null
          id: string
          kind: Database["public"]["Enums"]["lesson_kind"]
          module_id: string
          position: number
          status: Database["public"]["Enums"]["publication_state"]
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          course_id: string
          created_at?: string
          duration_minutes?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["lesson_kind"]
          module_id: string
          position: number
          status?: Database["public"]["Enums"]["publication_state"]
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          duration_minutes?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["lesson_kind"]
          module_id?: string
          position?: number
          status?: Database["public"]["Enums"]["publication_state"]
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_module_id_course_id_fkey"
            columns: ["module_id", "course_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      live_class_connections: {
        Row: {
          live_class_id: string
          zoom_meeting_id: string
        }
        ComputedFields: never
        Insert: {
          live_class_id: string
          zoom_meeting_id: string
        }
        Update: {
          live_class_id?: string
          zoom_meeting_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_class_connections_live_class_id_fkey"
            columns: ["live_class_id"]
            isOneToOne: true
            referencedRelation: "live_classes"
            referencedColumns: ["id"]
          },
        ]
      }
      live_classes: {
        Row: {
          auto_publish: boolean
          cohort_id: string
          created_at: string
          id: string
          schedule_item_id: string
        }
        ComputedFields: never
        Insert: {
          auto_publish?: boolean
          cohort_id: string
          created_at?: string
          id?: string
          schedule_item_id: string
        }
        Update: {
          auto_publish?: boolean
          cohort_id?: string
          created_at?: string
          id?: string
          schedule_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_classes_schedule_item_id_cohort_id_fkey"
            columns: ["schedule_item_id", "cohort_id"]
            isOneToOne: false
            referencedRelation: "cohort_schedule_items"
            referencedColumns: ["id", "cohort_id"]
          },
        ]
      }
      modules: {
        Row: {
          course_id: string
          created_at: string
          id: string
          position: number
          status: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          position: number
          status?: Database["public"]["Enums"]["publication_state"]
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          position?: number
          status?: Database["public"]["Enums"]["publication_state"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: { user_id: string; reminders: boolean; announcements: boolean; learning_email: boolean }
        Insert: { user_id: string; reminders?: boolean; announcements?: boolean; learning_email?: boolean }
        Update: { user_id?: string; reminders?: boolean; announcements?: boolean; learning_email?: boolean }
        Relationships: [{
          foreignKeyName: "notification_preferences_user_id_fkey"
          columns: ["user_id"]
          isOneToOne: true
          referencedRelation: "profiles"
          referencedColumns: ["id"]
        }]
      }
      notifications: {
        Row: {
          action_path: string | null
          event_key: string | null
          created_at: string
          id: string
          kind: string
          message: string
          read_at: string | null
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          action_path?: string | null
          event_key?: string | null
          created_at?: string
          id?: string
          kind: string
          message: string
          read_at?: string | null
          recipient_id: string
        }
        Update: {
          action_path?: string | null
          event_key?: string | null
          created_at?: string
          id?: string
          kind?: string
          message?: string
          read_at?: string | null
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      offerings: {
        Row: {
          access_days: number | null
          course_id: string
          created_at: string
          id: string
          manual_approval_required: boolean
          mode: Database["public"]["Enums"]["learning_mode"]
          status: Database["public"]["Enums"]["publication_state"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_days?: number | null
          course_id: string
          created_at?: string
          id?: string
          manual_approval_required?: boolean
          mode: Database["public"]["Enums"]["learning_mode"]
          status?: Database["public"]["Enums"]["publication_state"]
          updated_at?: string
        }
        Update: {
          access_days?: number | null
          course_id?: string
          created_at?: string
          id?: string
          manual_approval_required?: boolean
          mode?: Database["public"]["Enums"]["learning_mode"]
          status?: Database["public"]["Enums"]["publication_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offerings_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          currency: string
          id: string
          offering_id: string
          price_id: string
          reference: string
          status: Database["public"]["Enums"]["order_state"]
          student_id: string | null
          total_minor: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          id?: string
          offering_id: string
          price_id: string
          reference?: string
          status?: Database["public"]["Enums"]["order_state"]
          student_id?: string | null
          total_minor: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          offering_id?: string
          price_id?: string
          reference?: string
          status?: Database["public"]["Enums"]["order_state"]
          student_id?: string | null
          total_minor?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "offerings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_price_id_offering_id_currency_fkey"
            columns: ["price_id", "offering_id", "currency"]
            isOneToOne: false
            referencedRelation: "course_prices"
            referencedColumns: ["id", "offering_id", "currency"]
          },
          {
            foreignKeyName: "orders_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event_type: string
          id: string
          occurred_at: string
          payment_id: string | null
          processed_at: string | null
          processing_error_code: string | null
          provider: string
          provider_event_id: string
          received_at: string
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: string
          occurred_at: string
          payment_id?: string | null
          processed_at?: string | null
          processing_error_code?: string | null
          provider: string
          provider_event_id: string
          received_at?: string
        }
        Update: {
          event_type?: string
          id?: string
          occurred_at?: string
          payment_id?: string | null
          processed_at?: string | null
          processing_error_code?: string | null
          provider?: string
          provider_event_id?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_payment_id_provider_fkey"
            columns: ["payment_id", "provider"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id", "provider"]
          },
        ]
      }
      payments: {
        Row: {
          amount_minor: number
          created_at: string
          currency: string
          id: string
          order_id: string
          provider: string
          provider_payment_id: string
          settled_at: string | null
          status: Database["public"]["Enums"]["payment_state"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          currency: string
          id?: string
          order_id: string
          provider: string
          provider_payment_id: string
          settled_at?: string | null
          status?: Database["public"]["Enums"]["payment_state"]
          updated_at?: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          currency?: string
          id?: string
          order_id?: string
          provider?: string
          provider_payment_id?: string
          settled_at?: string | null
          status?: Database["public"]["Enums"]["payment_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_currency_fkey"
            columns: ["order_id", "currency"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id", "currency"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          description: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description: string
        }
        Update: {
          code?: string
          description?: string
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      privacy_requests: {
        Row: { id: string; requester_id: string; kind: string; status: string; created_at: string; updated_at: string; handled_by: string | null }
        Insert: { id?: string; requester_id: string; kind: string; status?: string; created_at?: string; updated_at?: string; handled_by?: string | null }
        Update: { id?: string; requester_id?: string; kind?: string; status?: string; created_at?: string; updated_at?: string; handled_by?: string | null }
        ComputedFields: never
        Relationships: [{ foreignKeyName: "privacy_requests_requester_id_fkey"; columns: ["requester_id"]; isOneToOne: false;
          referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "privacy_requests_handled_by_fkey"; columns: ["handled_by"]; isOneToOne: false;
          referencedRelation: "profiles"; referencedColumns: ["id"] }]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          suspended_at: string | null
          suspended_by: string | null
          time_zone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          suspended_at?: string | null
          suspended_by?: string | null
          time_zone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          suspended_at?: string | null
          suspended_by?: string | null
          time_zone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_suspended_by_fkey"
            columns: ["suspended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      programme_courses: {
        Row: {
          course_id: string
          position: number
          programme_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          position: number
          programme_id: string
        }
        Update: {
          course_id?: string
          position?: number
          programme_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "programme_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programme_courses_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["id"]
          },
        ]
      }
      programme_instructors: {
        Row: {
          instructor_id: string
          programme_id: string
        }
        ComputedFields: never
        Insert: {
          instructor_id: string
          programme_id: string
        }
        Update: {
          instructor_id?: string
          programme_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "programme_instructors_instructor_id_fkey"
            columns: ["instructor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programme_instructors_programme_id_fkey"
            columns: ["programme_id"]
            isOneToOne: false
            referencedRelation: "programmes"
            referencedColumns: ["id"]
          },
        ]
      }
      programmes: {
        Row: {
          cover_key: string | null
          created_at: string
          id: string
          slug: string
          status: Database["public"]["Enums"]["publication_state"]
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_key?: string | null
          created_at?: string
          id?: string
          slug: string
          status?: Database["public"]["Enums"]["publication_state"]
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          cover_key?: string | null
          created_at?: string
          id?: string
          slug?: string
          status?: Database["public"]["Enums"]["publication_state"]
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      quiz_answer_keys: {
        Row: {
          option_id: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          option_id: string
          question_id: string
        }
        Update: {
          option_id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_answer_keys_option_id_question_id_fkey"
            columns: ["option_id", "question_id"]
            isOneToOne: false
            referencedRelation: "quiz_options"
            referencedColumns: ["id", "question_id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          written_answers: NonNullable<Json>
          objective_points: number
          expires_at: string | null
          assessment_id: string
          attempt_number: number
          course_id: string
          enrolment_id: string
          id: string
          started_at: string
          status: Database["public"]["Enums"]["work_state"]
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          written_answers?: NonNullable<Json>
          objective_points?: number
          expires_at?: string | null
          assessment_id: string
          attempt_number: number
          course_id: string
          enrolment_id: string
          id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["work_state"]
          submitted_at?: string | null
        }
        Update: {
          written_answers?: NonNullable<Json>
          objective_points?: number
          expires_at?: string | null
          assessment_id?: string
          attempt_number?: number
          course_id?: string
          enrolment_id?: string
          id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["work_state"]
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_assessment_id_course_id_fkey"
            columns: ["assessment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "quiz_attempts_enrolment_id_course_id_fkey"
            columns: ["enrolment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      quiz_options: {
        Row: {
          id: string
          label: string
          position: number
          question_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          position: number
          question_id: string
        }
        Update: {
          id?: string
          label?: string
          position?: number
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          kind: string
          assessment_id: string
          id: string
          points: number
          position: number
          prompt: string
        }
        ComputedFields: never
        Insert: {
          kind?: string
          assessment_id: string
          id?: string
          points?: number
          position: number
          prompt: string
        }
        Update: {
          kind?: string
          assessment_id?: string
          id?: string
          points?: number
          position?: number
          prompt?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_responses: {
        Row: {
          assessment_id: string
          attempt_id: string
          option_id: string
          question_id: string
        }
        ComputedFields: never
        Insert: {
          assessment_id: string
          attempt_id: string
          option_id: string
          question_id: string
        }
        Update: {
          assessment_id?: string
          attempt_id?: string
          option_id?: string
          question_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_responses_attempt_id_assessment_id_fkey"
            columns: ["attempt_id", "assessment_id"]
            isOneToOne: false
            referencedRelation: "quiz_attempts"
            referencedColumns: ["id", "assessment_id"]
          },
          {
            foreignKeyName: "quiz_responses_option_id_question_id_fkey"
            columns: ["option_id", "question_id"]
            isOneToOne: false
            referencedRelation: "quiz_options"
            referencedColumns: ["id", "question_id"]
          },
          {
            foreignKeyName: "quiz_responses_question_id_assessment_id_fkey"
            columns: ["question_id", "assessment_id"]
            isOneToOne: false
            referencedRelation: "quiz_questions"
            referencedColumns: ["id", "assessment_id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_code: string
          role_code: string
        }
        ComputedFields: never
        Insert: {
          permission_code: string
          role_code: string
        }
        Update: {
          permission_code?: string
          role_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey"
            columns: ["permission_code"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "role_permissions_role_code_fkey"
            columns: ["role_code"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
        ]
      }
      roles: {
        Row: {
          code: string
          created_at: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          name?: string
        }
        Relationships: []
      }
      student_progress: {
        Row: {
          completed_at: string | null
          course_id: string
          created_at: string
          enrolment_id: string
          lesson_id: string
          position_seconds: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          course_id: string
          created_at?: string
          enrolment_id: string
          lesson_id: string
          position_seconds?: number
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          created_at?: string
          enrolment_id?: string
          lesson_id?: string
          position_seconds?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_progress_enrolment_id_course_id_fkey"
            columns: ["enrolment_id", "course_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id", "course_id"]
          },
          {
            foreignKeyName: "student_progress_lesson_id_course_id_fkey"
            columns: ["lesson_id", "course_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "course_id"]
          },
        ]
      }
      submission_files: {
        Row: {
          cleared_for_download: boolean
          created_at: string
          id: string
          object_key: string
          original_name: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          cleared_for_download?: boolean
          created_at?: string
          id?: string
          object_key: string
          original_name: string
          submission_id: string
        }
        Update: {
          cleared_for_download?: boolean
          created_at?: string
          id?: string
          object_key?: string
          original_name?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submission_files_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "assignment_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          role_code: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          role_code: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          role_code?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_code_fkey"
            columns: ["role_code"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_assets: {
        Row: {
          created_at: string
          duration_seconds: number | null
          id: string
          provider: string
          provider_asset_id: string
          status: Database["public"]["Enums"]["media_state"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          id?: string
          provider: string
          provider_asset_id: string
          status?: Database["public"]["Enums"]["media_state"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          id?: string
          provider?: string
          provider_asset_id?: string
          status?: Database["public"]["Enums"]["media_state"]
          updated_at?: string
        }
        Relationships: []
      }
      zoom_recordings: {
        Row: {
          title: string
          lesson_id: string | null
          created_at: string
          id: string
          live_class_id: string
          released_at: string | null
          status: Database["public"]["Enums"]["media_state"]
          updated_at: string
          video_asset_id: string | null
          zoom_recording_id: string
        }
        ComputedFields: never
        Insert: {
          title?: string
          lesson_id?: string | null
          created_at?: string
          id?: string
          live_class_id: string
          released_at?: string | null
          status?: Database["public"]["Enums"]["media_state"]
          updated_at?: string
          video_asset_id?: string | null
          zoom_recording_id: string
        }
        Update: {
          title?: string
          lesson_id?: string | null
          created_at?: string
          id?: string
          live_class_id?: string
          released_at?: string | null
          status?: Database["public"]["Enums"]["media_state"]
          updated_at?: string
          video_asset_id?: string | null
          zoom_recording_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "zoom_recordings_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zoom_recordings_live_class_id_fkey"
            columns: ["live_class_id"]
            isOneToOne: false
            referencedRelation: "live_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zoom_recordings_video_asset_id_fkey"
            columns: ["video_asset_id"]
            isOneToOne: true
            referencedRelation: "video_assets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      lms_approve_enrolment: {
        Args: {
          actor: string
          cohort?: string
          existing?: string
          offering: string
          target: string
        }
        Returns: string
      }
      lms_certificate_template: { Args: never; Returns: Json }
      lms_claim_communication_jobs: {
        Args: { batch?: number }
        Returns: { id: string; lease: string; template: string; title: string; action_path: string; address: string | null;
          idempotency_key: string; attempts: number; sandbox: boolean }[]
      }
      lms_queue_approved_notice: { Args: { target: string }; Returns: undefined }
      lms_collect_learning_notices: { Args: never; Returns: undefined }
      lms_finish_communication_job: { Args: { target: string; ticket: string; outcome: string; receipt?: string }; Returns: undefined }
      lms_publish_programme_announcement: { Args: { programme: string; headline: string; body: string }; Returns: string }
      lms_record_email_delivery: { Args: { message: string; state: Database["public"]["Enums"]["delivery_state"] }; Returns: undefined }
      lms_set_communication_setting: { Args: { setting: string; value: Json; programme?: string }; Returns: undefined }
      lms_zoom_join: { Args: { target: string; staff_view?: boolean }; Returns: string | null }
      lms_schedule_instructors: { Args: { target: string }; Returns: { schedule_id: string; instructor: string }[] }
      lms_zoom_manage: { Args: { target: string; operation: string; fields: Json }; Returns: string }
      lms_zoom_workspace: { Args: { target: string }; Returns: { class_id: string | null; meeting_id: string | null;
        auto_publish: boolean | null; job_state: string | null; problem: string | null }[] }
      lms_zoom_recording_jobs: { Args: { target: string }; Returns: { recording_id: string; stage: string; problem: string | null }[] }
      lms_zoom_enqueue_recordings: { Args: { meeting: string; instance: string; files: Json }; Returns: number }
      lms_zoom_claim: { Args: never; Returns: { id: string; lease: string; kind: string; stage: string; attempts: number;
        bunny_guid: string | null; allocation_started: boolean; zoom_instance: string | null; zoom_file: string | null;
        meeting: string | null; title: string; description: string; starts_at: string; ends_at: string | null }[] }
      lms_zoom_finish: { Args: { target: string; ticket: string; operation: string; fields: Json }; Returns: boolean }
      lms_zoom_manual_registration: { Args: { actor: string; target: string; title: string; provider: string; guid: string }; Returns: string }
      lms_consume_auth_rate: { Args: { kind: string; subject: string }; Returns: boolean }
      lms_prune_auth_rate: { Args: never; Returns: undefined }
      lms_stage_schema: { Args: never; Returns: string }
      lms_manage_privacy_request: { Args: { operation: string; request_kind?: string; target?: string }; Returns: string }
      lms_verify_certificate: { Args: { reference: string }; Returns: { title: string | null; initials: string | null;
        completed_on: string | null; state: string }[] }
      lms_whatsapp_configuration: { Args: { programme?: string }; Returns: { number: string | null; enquiry: string | null;
        payment: string | null; programme_enquiry: string | null }[] }
      lms_auth_context: {
        Args: Record<PropertyKey, never>
        Returns: {
          aal2: boolean
          role_codes: string[]
          strong_required: boolean
          suspended: boolean
          user_id: string
        }[]
      }
      lms_checkout_admin: {
        Args: { fields: Json; operation: string; target: string }
        Returns: undefined
      }
      lms_checkout_admin_list: {
        Args: {
          alphabet: boolean
          filter_state: string
          needle: string
          page_index: number
        }
        Returns: {
          checkout_state: string
          created_at: string
          currency: string
          programme: string
          reference: string
          total: number
          total_minor: number
        }[]
      }
      lms_checkout_apply: {
        Args: {
          event_id: string
          event_time: string
          event_type: string
          session_id: string
          snapshot: Json
          target: string
          version: number
        }
        Returns: undefined
      }
      lms_checkout_attach: {
        Args: { session_id: string; target: string }
        Returns: boolean
      }
      lms_guest_catalogue: Database["public"]["Functions"]["lms_checkout_catalogue"]
      lms_guest_quote: Database["public"]["Functions"]["lms_checkout_quote"]
      lms_guest_status: {
        Args: { purchase_reference: string; browser_digest: string }
        Returns: Database["public"]["Functions"]["lms_checkout_status"]["Returns"]
      }
      lms_guest_prepare: {
        Args: Database["public"]["Functions"]["lms_checkout_prepare"]["Args"] & { email: string; browser_digest: string }
        Returns: string
      }
      lms_guest_paid_account: {
        Args: { target: string }
        Returns: { recipient: string; learner: string | null }[]
      }
      lms_guest_bind: { Args: { target: string; learner: string }; Returns: undefined }
      lms_guest_invitation: { Args: { target: string; digest: string }; Returns: string | null }
      lms_checkout_catalogue: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_minor: number
          cohort_id: string
          cohort_name: string
          course_title: string
          currency: string
          delivery: Database["public"]["Enums"]["learning_mode"]
          manual_approval: boolean
          offering_id: string
          price_id: string
          programme_id: string
          programme_title: string
          starts_at: string
          summary: string
        }[]
      }
      lms_checkout_close_unlinked: {
        Args: { target: string }
        Returns: undefined
      }
      lms_checkout_discounts_admin: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          code: string
          offering_id: string
          percent_off: number
        }[]
      }
      lms_checkout_email_claim: {
        Args: { target?: string }
        Returns: {
          order_id: string
          recipient: string
        }[]
      }
      lms_checkout_email_sent: { Args: { target: string }; Returns: undefined }
      lms_checkout_event_failed: {
        Args: { event_id: string; event_time: string; event_type: string }
        Returns: undefined
      }
      lms_checkout_observation: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      lms_checkout_order_links: {
        Args: { purchase_references: string[] }
        Returns: {
          reference: string
        }[]
      }
      lms_checkout_prepare: {
        Args: {
          accepted: boolean
          cohort?: string
          discount: string
          expected_total: number
          learner: string
          phone?: string
          price: string
          programme: string
        }
        Returns: string
      }
      lms_checkout_quote: {
        Args: {
          cohort?: string
          discount: string
          price: string
          programme: string
        }
        Returns: {
          subtotal_minor: number
          total_minor: number
        }[]
      }
      lms_checkout_status: {
        Args: { purchase_reference: string }
        Returns: {
          checkout_state: string
          cohort: string
          course: string
          currency: string
          dispute_status: string
          email: string
          enrolment_id: string
          enrolment_status: Database["public"]["Enums"]["enrolment_state"]
          entitlement_status: Database["public"]["Enums"]["entitlement_state"]
          learner: string
          mode: Database["public"]["Enums"]["learning_mode"]
          offering_id: string
          order_id: string
          programme: string
          receipt_url: string
          reference: string
          refunded_minor: number
          review_required: boolean
          total_minor: number
        }[]
      }
      lms_checkout_totals: {
        Args: Record<PropertyKey, never>
        Returns: {
          currency: string
          disputes: number
          gross_minor: string
          net_minor: string
          refunded_minor: string
        }[]
      }
      lms_claim_invitation: {
        Args: { authenticated_user?: string; digest: string }
        Returns: {
          enrolment: string
          learner: string
          needs_password: boolean
          registered_email: string
        }[]
      }
      lms_curriculum_scope: {
        Args: { area: string; target: string }
        Returns: boolean
      }
      lms_curriculum_write: {
        Args: { fields: Json; operation: string }
        Returns: string
      }
      lms_dashboard_certificate: {
        Args: { operation: string; target: string }
        Returns: string
      }
      lms_dashboard_grade: {
        Args: { commentary: string; score: number; target: string }
        Returns: string
      }
      lms_dashboard_list: {
        Args: {
          alphabetical: boolean
          area: string
          needle: string
          page_number: number
          state: string
        }
        Returns: {
          detail: string
          id: string
          label: string
          occurred_at: string
          status: string
          total: number
        }[]
      }
      lms_dashboard_revenue: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_minor: string
          currency: string
          month: string
          payments: number
        }[]
      }
      lms_dashboard_roster: {
        Args: { page_number: number; self_paced?: boolean; target: string }
        Returns: {
          completed: number
          id: string
          published: number
          status: string
          student_name: string
          total: number
        }[]
      }
      lms_dashboard_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_enrolments: number
          pending_enrolments: number
          students: number
        }[]
      }
      lms_dashboard_support: { Args: { url: string }; Returns: undefined }
      lms_dashboard_support_url: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      lms_editor_answer_keys: {
        Args: { target: string }
        Returns: {
          option_id: string
          question_id: string
        }[]
      }
      lms_invitation_state: { Args: { digest: string }; Returns: string }
      lms_issue_invitation: {
        Args: { actor: string; digest: string; enrolment: string }
        Returns: {
          invitation_id: string
          registered_email: string
        }[]
      }
      lms_learning_path: {
        Args: { current_enrolment: string }
        Returns: {
          available: boolean
          completed: boolean
          duration_minutes: number
          kind: Database["public"]["Enums"]["lesson_kind"]
          last_opened: string
          lesson_id: string
          lesson_title: string
          module_title: string
          position_seconds: number
        }[]
      }
      lms_lookup_account: {
        Args: { actor: string; lookup_email: string }
        Returns: {
          registered_email: string
          user_id: string
        }[]
      }
      lms_manage_account: {
        Args: {
          actor: string
          cohort?: string
          operation: string
          target: string
        }
        Returns: undefined
      }
      lms_programme_completion: {
        Args: { current_enrolment: string }
        Returns: { programme_title: string; completed: number; total: number }[]
      }
      lms_quarantined_attachment: {
        Args: { target: string }
        Returns: string
      }
      lms_review_phase_eight: {
        Args: { operation: string; payload: Json; target: string }
        Returns: undefined
      }
      lms_start_assessment: {
        Args: { current_enrolment: string; target: string }
        Returns: string
      }
      lms_save_lesson_progress: {
        Args: {
          completed?: boolean
          current_enrolment: string
          seconds?: number
          target: string
        }
        Returns: undefined
      }
      lms_submit_learning_work: {
        Args: {
          current_enrolment: string
          response: Json
          target: string
          work_kind: string
        }
        Returns: string
      }
    }
    Enums: {
      delivery_state: "queued" | "sent" | "delivered" | "failed" | "bounced"
      enrolment_state: "pending" | "approved" | "rejected" | "withdrawn"
      entitlement_state: "active" | "suspended" | "revoked"
      learning_mode: "self_paced" | "instructor_led"
      lesson_kind:
        | "text"
        | "video"
        | "live"
        | "recording"
        | "assessment"
        | "assignment"
      media_state: "pending" | "processing" | "ready" | "failed"
      order_state: "open" | "confirmed" | "cancelled"
      payment_state:
        | "pending"
        | "processing"
        | "succeeded"
        | "failed"
        | "refunded"
        | "disputed"
      publication_state: "draft" | "published" | "archived"
      release_kind: "immediate" | "date" | "offset" | "manual" | "prerequisites"
      work_state: "draft" | "submitted" | "graded"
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
    Enums: {
      delivery_state: ["queued", "sent", "delivered", "failed", "bounced"],
      enrolment_state: ["pending", "approved", "rejected", "withdrawn"],
      entitlement_state: ["active", "suspended", "revoked"],
      learning_mode: ["self_paced", "instructor_led"],
      lesson_kind: [
        "text",
        "video",
        "live",
        "recording",
        "assessment",
        "assignment",
      ],
      media_state: ["pending", "processing", "ready", "failed"],
      order_state: ["open", "confirmed", "cancelled"],
      payment_state: [
        "pending",
        "processing",
        "succeeded",
        "failed",
        "refunded",
        "disputed",
      ],
      publication_state: ["draft", "published", "archived"],
      release_kind: ["immediate", "date", "offset", "manual", "prerequisites"],
      work_state: ["draft", "submitted", "graded"],
    },
  },
} as const
