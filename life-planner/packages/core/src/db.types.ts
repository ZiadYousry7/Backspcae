
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "activities": {
                  Row: {
                    "activity_date": string,"activity_type": string,"calories": number | null,"created_at": string,"deleted_at": string | null,"distance_m": number | null,"duration_min": number,"external_id": string | null,"id": string,"notes": string | null,"owner_id": string,"route": Json | null,"server_seq": number,"source": string,"started_at": string | null,"steps": number | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_date"?: string,"activity_type": string,"calories"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"distance_m"?: number | null,"duration_min": number,"external_id"?: string | null,"id"?: string,"notes"?: string | null,"owner_id": string,"route"?: Json | null,"server_seq"?: number,"source"?: string,"started_at"?: string | null,"steps"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "activity_date"?: string,"activity_type"?: string,"calories"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"distance_m"?: number | null,"duration_min"?: number,"external_id"?: string | null,"id"?: string,"notes"?: string | null,"owner_id"?: string,"route"?: Json | null,"server_seq"?: number,"source"?: string,"started_at"?: string | null,"steps"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"attachments": {
                  Row: {
                    "category": string,"created_at": string,"deleted_at": string | null,"entity_id": string,"entity_type": string,"file_name": string,"id": string,"mime_type": string | null,"org_id": string | null,"owner_id": string,"server_seq": number,"size_bytes": number | null,"storage_path": string,"supersedes_id": string | null,"updated_at": string,"version": number,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"created_at"?: string,"deleted_at"?: string | null,"entity_id": string,"entity_type": string,"file_name": string,"id"?: string,"mime_type"?: string | null,"org_id"?: string | null,"owner_id": string,"server_seq"?: number,"size_bytes"?: number | null,"storage_path": string,"supersedes_id"?: string | null,"updated_at"?: string,"version"?: number,"version_no"?: number
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"deleted_at"?: string | null,"entity_id"?: string,"entity_type"?: string,"file_name"?: string,"id"?: string,"mime_type"?: string | null,"org_id"?: string | null,"owner_id"?: string,"server_seq"?: number,"size_bytes"?: number | null,"storage_path"?: string,"supersedes_id"?: string | null,"updated_at"?: string,"version"?: number,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "attachments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attachments_supersedes_id_fkey"
      columns: ["supersedes_id"]
isOneToOne: false
      referencedRelation: "attachments"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"changes": NonNullable<Json>,"created_at": string,"entity": string,"entity_id": string,"id": number,"org_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"changes"?: NonNullable<Json>,"created_at"?: string,"entity": string,"entity_id": string,"id"?: never,"org_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"changes"?: NonNullable<Json>,"created_at"?: string,"entity"?: string,"entity_id"?: string,"id"?: never,"org_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"automation_runs": {
                  Row: {
                    "created_at": string,"details": NonNullable<Json>,"entity_id": string | null,"entity_type": string | null,"id": number,"kind": string,"org_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: never,"kind": string,"org_id": string,"status": string
                  }
                  Update: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: never,"kind"?: string,"org_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "automation_runs_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"automations": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"deleted_at": string | null,"id": string,"is_enabled": boolean,"kind": string,"org_id": string,"owner_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_enabled"?: boolean,"kind": string,"org_id": string,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_enabled"?: boolean,"kind"?: string,"org_id"?: string,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "automations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"books": {
                  Row: {
                    "author": string | null,"category": string | null,"completed_on": string | null,"cover_url": string | null,"created_at": string,"current_page": number,"deleted_at": string | null,"id": string,"is_favorite": boolean,"isbn": string | null,"owner_id": string,"rating": number | null,"review": string | null,"server_seq": number,"shelf": string | null,"started_on": string | null,"status": string,"title": string,"total_pages": number | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author"?: string | null,"category"?: string | null,"completed_on"?: string | null,"cover_url"?: string | null,"created_at"?: string,"current_page"?: number,"deleted_at"?: string | null,"id"?: string,"is_favorite"?: boolean,"isbn"?: string | null,"owner_id": string,"rating"?: number | null,"review"?: string | null,"server_seq"?: number,"shelf"?: string | null,"started_on"?: string | null,"status"?: string,"title": string,"total_pages"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "author"?: string | null,"category"?: string | null,"completed_on"?: string | null,"cover_url"?: string | null,"created_at"?: string,"current_page"?: number,"deleted_at"?: string | null,"id"?: string,"is_favorite"?: boolean,"isbn"?: string | null,"owner_id"?: string,"rating"?: number | null,"review"?: string | null,"server_seq"?: number,"shelf"?: string | null,"started_on"?: string | null,"status"?: string,"title"?: string,"total_pages"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"budgets": {
                  Row: {
                    "amount_minor": number,"category": string | null,"created_at": string,"currency": string,"deleted_at": string | null,"id": string,"month": string,"owner_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"category"?: string | null,"created_at"?: string,"currency": string,"deleted_at"?: string | null,"id"?: string,"month": string,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "amount_minor"?: number,"category"?: string | null,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"month"?: string,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"comments": {
                  Row: {
                    "body": string,"created_at": string,"deleted_at": string | null,"entity_id": string,"entity_type": string,"id": string,"mentions": (string)[],"org_id": string | null,"owner_id": string,"parent_id": string | null,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"deleted_at"?: string | null,"entity_id": string,"entity_type": string,"id"?: string,"mentions"?: (string)[],"org_id"?: string | null,"owner_id": string,"parent_id"?: string | null,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"deleted_at"?: string | null,"entity_id"?: string,"entity_type"?: string,"id"?: string,"mentions"?: (string)[],"org_id"?: string | null,"owner_id"?: string,"parent_id"?: string | null,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "code": string,"color": string,"created_at": string,"deleted_at": string | null,"id": string,"is_active": boolean,"name": string,"org_id": string,"owner_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"color"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"org_id": string,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "code"?: string,"color"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"org_id"?: string,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "departments_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "all_day": boolean,"category": string,"color": string | null,"created_at": string,"deleted_at": string | null,"description": string | null,"ends_at": string | null,"id": string,"location": string | null,"owner_id": string,"recurrence": Json | null,"reminder_minutes": number | null,"server_seq": number,"starts_at": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"category"?: string,"color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"ends_at"?: string | null,"id"?: string,"location"?: string | null,"owner_id": string,"recurrence"?: Json | null,"reminder_minutes"?: number | null,"server_seq"?: number,"starts_at": string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "all_day"?: boolean,"category"?: string,"color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"ends_at"?: string | null,"id"?: string,"location"?: string | null,"owner_id"?: string,"recurrence"?: Json | null,"reminder_minutes"?: number | null,"server_seq"?: number,"starts_at"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"exchange_rates": {
                  Row: {
                    "as_of": string,"base": string,"created_at": string,"deleted_at": string | null,"id": string,"owner_id": string,"quote": string,"rate": number,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "as_of"?: string,"base": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id": string,"quote": string,"rate": number,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "as_of"?: string,"base"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id"?: string,"quote"?: string,"rate"?: number,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"financial_accounts": {
                  Row: {
                    "created_at": string,"currency": string,"deleted_at": string | null,"id": string,"is_archived": boolean,"kind": string,"name": string,"opening_balance_minor": number,"owner_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": string,"deleted_at"?: string | null,"id"?: string,"is_archived"?: boolean,"kind"?: string,"name": string,"opening_balance_minor"?: number,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"is_archived"?: boolean,"kind"?: string,"name"?: string,"opening_balance_minor"?: number,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"goal_milestones": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"done_at": string | null,"due_date": string | null,"goal_id": string,"id": string,"is_done": boolean,"kind": string,"owner_id": string,"server_seq": number,"sort_order": number,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"done_at"?: string | null,"due_date"?: string | null,"goal_id": string,"id"?: string,"is_done"?: boolean,"kind"?: string,"owner_id": string,"server_seq"?: number,"sort_order"?: number,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"done_at"?: string | null,"due_date"?: string | null,"goal_id"?: string,"id"?: string,"is_done"?: boolean,"kind"?: string,"owner_id"?: string,"server_seq"?: number,"sort_order"?: number,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_milestones_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "category": Database["public"]['Enums']["goal_category"],"completed_at": string | null,"created_at": string,"current_value": number,"deleted_at": string | null,"description": string | null,"id": string,"notes": string | null,"owner_id": string,"priority": Database["public"]['Enums']["task_priority"],"server_seq": number,"start_date": string | null,"status": Database["public"]['Enums']["goal_status"],"target_date": string | null,"target_value": number | null,"title": string,"unit": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["goal_category"],"completed_at"?: string | null,"created_at"?: string,"current_value"?: number,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"notes"?: string | null,"owner_id": string,"priority"?: Database["public"]['Enums']["task_priority"],"server_seq"?: number,"start_date"?: string | null,"status"?: Database["public"]['Enums']["goal_status"],"target_date"?: string | null,"target_value"?: number | null,"title": string,"unit"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["goal_category"],"completed_at"?: string | null,"created_at"?: string,"current_value"?: number,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"notes"?: string | null,"owner_id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"server_seq"?: number,"start_date"?: string | null,"status"?: Database["public"]['Enums']["goal_status"],"target_date"?: string | null,"target_value"?: number | null,"title"?: string,"unit"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"habit_logs": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"habit_id": string,"id": string,"log_date": string,"note": string | null,"owner_id": string,"server_seq": number,"updated_at": string,"value": number,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"habit_id": string,"id": string,"log_date": string,"note"?: string | null,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"value"?: number,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"habit_id"?: string,"id"?: string,"log_date"?: string,"note"?: string | null,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"value"?: number,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_logs_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    }
                  ]
                },"habits": {
                  Row: {
                    "color": string,"created_at": string,"deleted_at": string | null,"description": string | null,"frequency": string,"habit_type": string,"icon": string | null,"id": string,"is_archived": boolean,"name": string,"owner_id": string,"reminder_time": string | null,"schedule_days": (number)[],"server_seq": number,"start_date": string,"target_value": number,"times_per_period": number,"unit": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"frequency"?: string,"habit_type"?: string,"icon"?: string | null,"id"?: string,"is_archived"?: boolean,"name": string,"owner_id": string,"reminder_time"?: string | null,"schedule_days"?: (number)[],"server_seq"?: number,"start_date"?: string,"target_value"?: number,"times_per_period"?: number,"unit"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"frequency"?: string,"habit_type"?: string,"icon"?: string | null,"id"?: string,"is_archived"?: boolean,"name"?: string,"owner_id"?: string,"reminder_time"?: string | null,"schedule_days"?: (number)[],"server_seq"?: number,"start_date"?: string,"target_value"?: number,"times_per_period"?: number,"unit"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"important_dates": {
                  Row: {
                    "created_at": string,"date_type": string,"deleted_at": string | null,"event_date": string,"id": string,"name": string,"notes": string | null,"owner_id": string,"relationship": string | null,"reminder_days": (number)[],"server_seq": number,"updated_at": string,"version": number,"year_known": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"date_type"?: string,"deleted_at"?: string | null,"event_date": string,"id"?: string,"name": string,"notes"?: string | null,"owner_id": string,"relationship"?: string | null,"reminder_days"?: (number)[],"server_seq"?: number,"updated_at"?: string,"version"?: number,"year_known"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"date_type"?: string,"deleted_at"?: string | null,"event_date"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"owner_id"?: string,"relationship"?: string | null,"reminder_days"?: (number)[],"server_seq"?: number,"updated_at"?: string,"version"?: number,"year_known"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"journal_entries": {
                  Row: {
                    "body": string | null,"challenges": string | null,"created_at": string,"deleted_at": string | null,"entry_date": string,"gratitude": (string)[],"highlights": string | null,"id": string,"mood": Database["public"]['Enums']["mood"] | null,"owner_id": string,"reflections": string | null,"server_seq": number,"tags": (string)[],"title": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"challenges"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"entry_date"?: string,"gratitude"?: (string)[],"highlights"?: string | null,"id"?: string,"mood"?: Database["public"]['Enums']["mood"] | null,"owner_id": string,"reflections"?: string | null,"server_seq"?: number,"tags"?: (string)[],"title"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "body"?: string | null,"challenges"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"entry_date"?: string,"gratitude"?: (string)[],"highlights"?: string | null,"id"?: string,"mood"?: Database["public"]['Enums']["mood"] | null,"owner_id"?: string,"reflections"?: string | null,"server_seq"?: number,"tags"?: (string)[],"title"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"learning_projects": {
                  Row: {
                    "created_at": string,"deadline": string | null,"deleted_at": string | null,"goal_id": string | null,"id": string,"kind": string,"notes": string | null,"owner_id": string,"progress_pct": number,"provider": string | null,"server_seq": number,"start_date": string | null,"status": string,"target_hours": number | null,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deadline"?: string | null,"deleted_at"?: string | null,"goal_id"?: string | null,"id"?: string,"kind"?: string,"notes"?: string | null,"owner_id": string,"progress_pct"?: number,"provider"?: string | null,"server_seq"?: number,"start_date"?: string | null,"status"?: string,"target_hours"?: number | null,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deadline"?: string | null,"deleted_at"?: string | null,"goal_id"?: string | null,"id"?: string,"kind"?: string,"notes"?: string | null,"owner_id"?: string,"progress_pct"?: number,"provider"?: string | null,"server_seq"?: number,"start_date"?: string | null,"status"?: string,"target_hours"?: number | null,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_projects_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_sessions": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"minutes": number,"note": string | null,"owner_id": string,"project_id": string,"server_seq": number,"session_date": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"minutes": number,"note"?: string | null,"owner_id": string,"project_id": string,"server_seq"?: number,"session_date"?: string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"minutes"?: number,"note"?: string | null,"owner_id"?: string,"project_id"?: string,"server_seq"?: number,"session_date"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_sessions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "learning_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"meeting_action_items": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"due_date": string | null,"id": string,"meeting_id": string,"owner_id": string,"responsible_id": string | null,"server_seq": number,"task_id": string | null,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"due_date"?: string | null,"id"?: string,"meeting_id": string,"owner_id": string,"responsible_id"?: string | null,"server_seq"?: number,"task_id"?: string | null,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"due_date"?: string | null,"id"?: string,"meeting_id"?: string,"owner_id"?: string,"responsible_id"?: string | null,"server_seq"?: number,"task_id"?: string | null,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "meeting_action_items_meeting_id_fkey"
      columns: ["meeting_id"]
isOneToOne: false
      referencedRelation: "meetings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meeting_action_items_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"meeting_participants": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"email": string | null,"id": string,"meeting_id": string,"name": string | null,"owner_id": string,"server_seq": number,"updated_at": string,"user_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"email"?: string | null,"id"?: string,"meeting_id": string,"name"?: string | null,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"user_id"?: string | null,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"email"?: string | null,"id"?: string,"meeting_id"?: string,"name"?: string | null,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"user_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "meeting_participants_meeting_id_fkey"
      columns: ["meeting_id"]
isOneToOne: false
      referencedRelation: "meetings"
      referencedColumns: ["id"]
    }
                  ]
                },"meetings": {
                  Row: {
                    "agenda": string | null,"created_at": string,"decisions": string | null,"deleted_at": string | null,"ends_at": string | null,"id": string,"location": string | null,"notes": string | null,"npd_project_id": string | null,"online_link": string | null,"org_id": string | null,"owner_id": string,"project_id": string | null,"series_key": string | null,"server_seq": number,"starts_at": string,"status": string,"title": string,"updated_at": string,"version": number,"workspace": Database["public"]['Enums']["workspace_kind"]
                  }
                  ComputedFields: never
                  Insert: {
                    "agenda"?: string | null,"created_at"?: string,"decisions"?: string | null,"deleted_at"?: string | null,"ends_at"?: string | null,"id"?: string,"location"?: string | null,"notes"?: string | null,"npd_project_id"?: string | null,"online_link"?: string | null,"org_id"?: string | null,"owner_id": string,"project_id"?: string | null,"series_key"?: string | null,"server_seq"?: number,"starts_at": string,"status"?: string,"title": string,"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Update: {
                    "agenda"?: string | null,"created_at"?: string,"decisions"?: string | null,"deleted_at"?: string | null,"ends_at"?: string | null,"id"?: string,"location"?: string | null,"notes"?: string | null,"npd_project_id"?: string | null,"online_link"?: string | null,"org_id"?: string | null,"owner_id"?: string,"project_id"?: string | null,"series_key"?: string | null,"server_seq"?: number,"starts_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "meetings_npd_fk"
      columns: ["npd_project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetings_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meetings_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"mood_logs": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"log_date": string,"mood": Database["public"]['Enums']["mood"],"note": string | null,"owner_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id": string,"log_date": string,"mood": Database["public"]['Enums']["mood"],"note"?: string | null,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"log_date"?: string,"mood"?: Database["public"]['Enums']["mood"],"note"?: string | null,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"notification_outbox": {
                  Row: {
                    "attempts": number,"channel": string,"created_at": string,"id": number,"last_error": string | null,"notification_id": string | null,"recipient": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel": string,"created_at"?: string,"id"?: never,"last_error"?: string | null,"notification_id"?: string | null,"recipient": string,"status"?: string
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"created_at"?: string,"id"?: never,"last_error"?: string | null,"notification_id"?: string | null,"recipient"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_outbox_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"deleted_at": string | null,"entity_id": string | null,"entity_type": string | null,"id": string,"kind": string,"org_id": string | null,"owner_id": string,"read_at": string | null,"server_seq": number,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"kind": string,"org_id"?: string | null,"owner_id": string,"read_at"?: string | null,"server_seq"?: number,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"entity_id"?: string | null,"entity_type"?: string | null,"id"?: string,"kind"?: string,"org_id"?: string | null,"owner_id"?: string,"read_at"?: string | null,"server_seq"?: number,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_approval_decisions": {
                  Row: {
                    "client_decided_at": string | null,"comments": string | null,"created_at": string,"decision": string,"deleted_at": string | null,"evidence_attachment_ids": (string)[],"id": string,"owner_id": string,"request_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "client_decided_at"?: string | null,"comments"?: string | null,"created_at"?: string,"decision": string,"deleted_at"?: string | null,"evidence_attachment_ids"?: (string)[],"id"?: string,"owner_id": string,"request_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "client_decided_at"?: string | null,"comments"?: string | null,"created_at"?: string,"decision"?: string,"deleted_at"?: string | null,"evidence_attachment_ids"?: (string)[],"id"?: string,"owner_id"?: string,"request_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_approval_decisions_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "npd_approval_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_approval_requests": {
                  Row: {
                    "approver_id": string | null,"created_at": string,"decided_at": string | null,"deleted_at": string | null,"department_id": string | null,"due_at": string | null,"escalated_at": string | null,"id": string,"org_id": string,"owner_id": string,"project_id": string,"requirement_id": string | null,"server_seq": number,"stage": number,"status": string,"subject_id": string | null,"subject_type": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approver_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"deleted_at"?: string | null,"department_id"?: string | null,"due_at"?: string | null,"escalated_at"?: string | null,"id"?: string,"org_id": string,"owner_id": string,"project_id": string,"requirement_id"?: string | null,"server_seq"?: number,"stage": number,"status"?: string,"subject_id"?: string | null,"subject_type"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "approver_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"deleted_at"?: string | null,"department_id"?: string | null,"due_at"?: string | null,"escalated_at"?: string | null,"id"?: string,"org_id"?: string,"owner_id"?: string,"project_id"?: string,"requirement_id"?: string | null,"server_seq"?: number,"stage"?: number,"status"?: string,"subject_id"?: string | null,"subject_type"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_approval_requests_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_approval_requests_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_approval_requests_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_approval_requests_requirement_id_fkey"
      columns: ["requirement_id"]
isOneToOne: false
      referencedRelation: "npd_stage_requirements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_approval_requests_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"npd_checklist_items": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"deleted_at": string | null,"done_at": string | null,"due_date": string | null,"id": string,"is_done": boolean,"label": string,"owner_id": string,"project_id": string,"requirement_id": string | null,"server_seq": number,"stage": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"done_at"?: string | null,"due_date"?: string | null,"id"?: string,"is_done"?: boolean,"label": string,"owner_id": string,"project_id": string,"requirement_id"?: string | null,"server_seq"?: number,"stage": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"done_at"?: string | null,"due_date"?: string | null,"id"?: string,"is_done"?: boolean,"label"?: string,"owner_id"?: string,"project_id"?: string,"requirement_id"?: string | null,"server_seq"?: number,"stage"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_checklist_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_checklist_items_requirement_id_fkey"
      columns: ["requirement_id"]
isOneToOne: false
      referencedRelation: "npd_stage_requirements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_checklist_items_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"npd_costing_lines": {
                  Row: {
                    "category": string,"costing_id": string,"created_at": string,"deleted_at": string | null,"id": string,"is_variable": boolean,"label": string,"owner_id": string,"quantity": number,"server_seq": number,"unit": string,"unit_cost_minor": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"costing_id": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_variable"?: boolean,"label": string,"owner_id": string,"quantity"?: number,"server_seq"?: number,"unit"?: string,"unit_cost_minor": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "category"?: string,"costing_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_variable"?: boolean,"label"?: string,"owner_id"?: string,"quantity"?: number,"server_seq"?: number,"unit"?: string,"unit_cost_minor"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_costing_lines_costing_id_fkey"
      columns: ["costing_id"]
isOneToOne: false
      referencedRelation: "npd_costings"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_costings": {
                  Row: {
                    "approved_at": string | null,"created_at": string,"currency": string,"deleted_at": string | null,"id": string,"kind": string,"notes": string | null,"output_qty": number,"output_unit": string,"owner_id": string,"project_id": string,"selling_price_minor": number | null,"server_seq": number,"status": string,"updated_at": string,"version": number,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"created_at"?: string,"currency": string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"notes"?: string | null,"output_qty"?: number,"output_unit"?: string,"owner_id": string,"project_id": string,"selling_price_minor"?: number | null,"server_seq"?: number,"status"?: string,"updated_at"?: string,"version"?: number,"version_no": number
                  }
                  Update: {
                    "approved_at"?: string | null,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"notes"?: string | null,"output_qty"?: number,"output_unit"?: string,"owner_id"?: string,"project_id"?: string,"selling_price_minor"?: number | null,"server_seq"?: number,"status"?: string,"updated_at"?: string,"version"?: number,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_costings_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_forecasts": {
                  Row: {
                    "actual_quantity": number | null,"actual_revenue_minor": number | null,"channel": string,"created_at": string,"currency": string,"deleted_at": string | null,"expected_revenue_minor": number | null,"id": string,"owner_id": string,"period_end": string,"period_start": string,"project_id": string,"quantity": number,"server_seq": number,"status": string,"unit": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_quantity"?: number | null,"actual_revenue_minor"?: number | null,"channel"?: string,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"expected_revenue_minor"?: number | null,"id"?: string,"owner_id": string,"period_end": string,"period_start": string,"project_id": string,"quantity": number,"server_seq"?: number,"status"?: string,"unit": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "actual_quantity"?: number | null,"actual_revenue_minor"?: number | null,"channel"?: string,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"expected_revenue_minor"?: number | null,"id"?: string,"owner_id"?: string,"period_end"?: string,"period_start"?: string,"project_id"?: string,"quantity"?: number,"server_seq"?: number,"status"?: string,"unit"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_forecasts_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_formulation_items": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"formulation_id": string,"id": string,"ingredient": string,"owner_id": string,"quantity": number,"server_seq": number,"sort_order": number,"specification": string | null,"unit": string,"unit_cost_minor": number | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"formulation_id": string,"id"?: string,"ingredient": string,"owner_id": string,"quantity": number,"server_seq"?: number,"sort_order"?: number,"specification"?: string | null,"unit": string,"unit_cost_minor"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"formulation_id"?: string,"id"?: string,"ingredient"?: string,"owner_id"?: string,"quantity"?: number,"server_seq"?: number,"sort_order"?: number,"specification"?: string | null,"unit"?: string,"unit_cost_minor"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_formulation_items_formulation_id_fkey"
      columns: ["formulation_id"]
isOneToOne: false
      referencedRelation: "npd_formulations"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_formulations": {
                  Row: {
                    "approved_at": string | null,"batch_size": number,"batch_unit": string,"created_at": string,"deleted_at": string | null,"id": string,"name": string,"notes": string | null,"owner_id": string,"project_id": string,"rnd_engineer_id": string | null,"server_seq": number,"status": string,"updated_at": string,"version": number,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"batch_size"?: number,"batch_unit"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"owner_id": string,"project_id": string,"rnd_engineer_id"?: string | null,"server_seq"?: number,"status"?: string,"updated_at"?: string,"version"?: number,"version_no": number
                  }
                  Update: {
                    "approved_at"?: string | null,"batch_size"?: number,"batch_unit"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"owner_id"?: string,"project_id"?: string,"rnd_engineer_id"?: string | null,"server_seq"?: number,"status"?: string,"updated_at"?: string,"version"?: number,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_formulations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_performance": {
                  Row: {
                    "cogs_minor": number | null,"complaints": number,"created_at": string,"currency": string,"customer_feedback": string | null,"deleted_at": string | null,"id": string,"market_acceptance": number | null,"owner_id": string,"period_end": string,"period_start": string,"production_issues": string | null,"project_id": string,"returns_qty": number,"revenue_minor": number,"sales_qty": number,"server_seq": number,"unit": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cogs_minor"?: number | null,"complaints"?: number,"created_at"?: string,"currency"?: string,"customer_feedback"?: string | null,"deleted_at"?: string | null,"id"?: string,"market_acceptance"?: number | null,"owner_id": string,"period_end": string,"period_start": string,"production_issues"?: string | null,"project_id": string,"returns_qty"?: number,"revenue_minor"?: number,"sales_qty"?: number,"server_seq"?: number,"unit": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "cogs_minor"?: number | null,"complaints"?: number,"created_at"?: string,"currency"?: string,"customer_feedback"?: string | null,"deleted_at"?: string | null,"id"?: string,"market_acceptance"?: number | null,"owner_id"?: string,"period_end"?: string,"period_start"?: string,"production_issues"?: string | null,"project_id"?: string,"returns_qty"?: number,"revenue_minor"?: number,"sales_qty"?: number,"server_seq"?: number,"unit"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_performance_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_project_departments": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"department_id": string,"due_date": string | null,"id": string,"owner_id": string,"project_id": string,"responsibilities": string | null,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id": string,"due_date"?: string | null,"id"?: string,"owner_id": string,"project_id": string,"responsibilities"?: string | null,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string,"due_date"?: string | null,"id"?: string,"owner_id"?: string,"project_id"?: string,"responsibilities"?: string | null,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_project_departments_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_project_departments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_project_members": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"department_id": string | null,"id": string,"notify": boolean,"owner_id": string,"project_id": string,"role": string,"server_seq": number,"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"id"?: string,"notify"?: boolean,"owner_id": string,"project_id": string,"role"?: string,"server_seq"?: number,"updated_at"?: string,"user_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"id"?: string,"notify"?: boolean,"owner_id"?: string,"project_id"?: string,"role"?: string,"server_seq"?: number,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_project_members_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_project_members_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_projects": {
                  Row: {
                    "barcode": string | null,"business_opportunity": string | null,"category": string | null,"cc_user_ids": (string)[],"competitor_products": string | null,"created_at": string,"currency": string,"customer_problem": string | null,"deleted_at": string | null,"description": string | null,"direct_manager_id": string | null,"est_cost_minor": number | null,"expected_price_minor": number | null,"expected_volume": number | null,"final_product_name": string | null,"first_presentation_date": string | null,"id": string,"launch_date": string | null,"name": string,"official_start_date": string | null,"org_id": string,"owner_id": string,"product_code": string | null,"project_code": string | null,"project_owner_id": string | null,"server_seq": number,"stage": number,"status": string,"strategic_importance": string,"submitted_at": string,"target_customer": string | null,"target_launch_date": string | null,"target_market": string | null,"updated_at": string,"version": number,"volume_unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"business_opportunity"?: string | null,"category"?: string | null,"cc_user_ids"?: (string)[],"competitor_products"?: string | null,"created_at"?: string,"currency"?: string,"customer_problem"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"direct_manager_id"?: string | null,"est_cost_minor"?: number | null,"expected_price_minor"?: number | null,"expected_volume"?: number | null,"final_product_name"?: string | null,"first_presentation_date"?: string | null,"id"?: string,"launch_date"?: string | null,"name": string,"official_start_date"?: string | null,"org_id": string,"owner_id": string,"product_code"?: string | null,"project_code"?: string | null,"project_owner_id"?: string | null,"server_seq"?: number,"stage"?: number,"status"?: string,"strategic_importance"?: string,"submitted_at"?: string,"target_customer"?: string | null,"target_launch_date"?: string | null,"target_market"?: string | null,"updated_at"?: string,"version"?: number,"volume_unit"?: string | null
                  }
                  Update: {
                    "barcode"?: string | null,"business_opportunity"?: string | null,"category"?: string | null,"cc_user_ids"?: (string)[],"competitor_products"?: string | null,"created_at"?: string,"currency"?: string,"customer_problem"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"direct_manager_id"?: string | null,"est_cost_minor"?: number | null,"expected_price_minor"?: number | null,"expected_volume"?: number | null,"final_product_name"?: string | null,"first_presentation_date"?: string | null,"id"?: string,"launch_date"?: string | null,"name"?: string,"official_start_date"?: string | null,"org_id"?: string,"owner_id"?: string,"product_code"?: string | null,"project_code"?: string | null,"project_owner_id"?: string | null,"server_seq"?: number,"stage"?: number,"status"?: string,"strategic_importance"?: string,"submitted_at"?: string,"target_customer"?: string | null,"target_launch_date"?: string | null,"target_market"?: string | null,"updated_at"?: string,"version"?: number,"volume_unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_projects_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_projects_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"npd_risks": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"description": string | null,"id": string,"impact": number,"mitigation": string | null,"owner_id": string,"probability": number,"project_id": string,"risk_owner_id": string | null,"server_seq": number,"status": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"impact"?: number,"mitigation"?: string | null,"owner_id": string,"probability"?: number,"project_id": string,"risk_owner_id"?: string | null,"server_seq"?: number,"status"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"impact"?: number,"mitigation"?: string | null,"owner_id"?: string,"probability"?: number,"project_id"?: string,"risk_owner_id"?: string | null,"server_seq"?: number,"status"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_risks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_samples": {
                  Row: {
                    "cost_minor": number | null,"created_at": string,"currency": string,"deleted_at": string | null,"feedback": string | null,"formulation_id": string | null,"id": string,"ingredients": string | null,"owner_id": string,"project_id": string,"quality_evaluation": string | null,"sample_code": string,"sample_date": string,"server_seq": number,"status": string,"test_results": NonNullable<Json>,"updated_at": string,"version": number,"version_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_minor"?: number | null,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"feedback"?: string | null,"formulation_id"?: string | null,"id"?: string,"ingredients"?: string | null,"owner_id": string,"project_id": string,"quality_evaluation"?: string | null,"sample_code": string,"sample_date"?: string,"server_seq"?: number,"status"?: string,"test_results"?: NonNullable<Json>,"updated_at"?: string,"version"?: number,"version_no": number
                  }
                  Update: {
                    "cost_minor"?: number | null,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"feedback"?: string | null,"formulation_id"?: string | null,"id"?: string,"ingredients"?: string | null,"owner_id"?: string,"project_id"?: string,"quality_evaluation"?: string | null,"sample_code"?: string,"sample_date"?: string,"server_seq"?: number,"status"?: string,"test_results"?: NonNullable<Json>,"updated_at"?: string,"version"?: number,"version_no"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_samples_formulation_id_fkey"
      columns: ["formulation_id"]
isOneToOne: false
      referencedRelation: "npd_formulations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_samples_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_stage_data": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"deleted_at": string | null,"id": string,"owner_id": string,"project_id": string,"section": string,"server_seq": number,"stage": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"owner_id": string,"project_id": string,"section": string,"server_seq"?: number,"stage": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"owner_id"?: string,"project_id"?: string,"section"?: string,"server_seq"?: number,"stage"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_stage_data_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_stage_data_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"npd_stage_history": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"from_stage": number | null,"id": string,"note": string | null,"owner_id": string,"project_id": string,"server_seq": number,"to_stage": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"from_stage"?: number | null,"id"?: string,"note"?: string | null,"owner_id": string,"project_id": string,"server_seq"?: number,"to_stage": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"from_stage"?: number | null,"id"?: string,"note"?: string | null,"owner_id"?: string,"project_id"?: string,"server_seq"?: number,"to_stage"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_stage_history_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"npd_stage_plan": {
                  Row: {
                    "actual_end": string | null,"actual_start": string | null,"created_at": string,"deleted_at": string | null,"id": string,"owner_id": string,"planned_end": string | null,"planned_start": string | null,"project_id": string,"server_seq": number,"stage": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_end"?: string | null,"actual_start"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id": string,"planned_end"?: string | null,"planned_start"?: string | null,"project_id": string,"server_seq"?: number,"stage": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "actual_end"?: string | null,"actual_start"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id"?: string,"planned_end"?: string | null,"planned_start"?: string | null,"project_id"?: string,"server_seq"?: number,"stage"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_stage_plan_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_stage_plan_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"npd_stage_requirements": {
                  Row: {
                    "code": string,"created_at": string,"deleted_at": string | null,"department_id": string | null,"id": string,"is_mandatory": boolean,"kind": string,"label": string,"org_id": string,"owner_id": string,"server_seq": number,"sort_order": number,"stage": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"id"?: string,"is_mandatory"?: boolean,"kind": string,"label": string,"org_id": string,"owner_id": string,"server_seq"?: number,"sort_order"?: number,"stage": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"id"?: string,"is_mandatory"?: boolean,"kind"?: string,"label"?: string,"org_id"?: string,"owner_id"?: string,"server_seq"?: number,"sort_order"?: number,"stage"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_stage_requirements_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_stage_requirements_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_stage_requirements_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"npd_stages": {
                  Row: {
                    "code": string,"name": string,"stage": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"name": string,"stage": number
                  }
                  Update: {
                    "code"?: string,"name"?: string,"stage"?: number
                  }
                  Relationships: [
                    
                  ]
                },"npd_task_templates": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"department_id": string | null,"id": string,"is_active": boolean,"kind": string,"offset_days": number,"org_id": string,"owner_id": string,"server_seq": number,"stage": number,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"offset_days"?: number,"org_id": string,"owner_id": string,"server_seq"?: number,"stage": number,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"offset_days"?: number,"org_id"?: string,"owner_id"?: string,"server_seq"?: number,"stage"?: number,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "npd_task_templates_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_task_templates_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "npd_task_templates_stage_fkey"
      columns: ["stage"]
isOneToOne: false
      referencedRelation: "npd_stages"
      referencedColumns: ["stage"]
    }
                  ]
                },"org_invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"deleted_at": string | null,"department_id": string | null,"email": string,"expires_at": string,"id": string,"org_id": string,"owner_id": string,"role": Database["public"]['Enums']["org_role"],"server_seq": number,"token": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"email": string,"expires_at"?: string,"id"?: string,"org_id": string,"owner_id": string,"role"?: Database["public"]['Enums']["org_role"],"server_seq"?: number,"token"?: string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"org_id"?: string,"owner_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"server_seq"?: number,"token"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_invitations_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_invitations_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"org_members": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"department_id": string | null,"direct_manager_id": string | null,"id": string,"org_id": string,"owner_id": string,"role": Database["public"]['Enums']["org_role"],"server_seq": number,"status": Database["public"]['Enums']["member_status"],"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"direct_manager_id"?: string | null,"id"?: string,"org_id": string,"owner_id": string,"role"?: Database["public"]['Enums']["org_role"],"server_seq"?: number,"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string | null,"direct_manager_id"?: string | null,"id"?: string,"org_id"?: string,"owner_id"?: string,"role"?: Database["public"]['Enums']["org_role"],"server_seq"?: number,"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_members_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "org_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "allow_self_approval": boolean,"created_at": string,"deleted_at": string | null,"id": string,"name": string,"npd_start_rule": string,"owner_id": string,"rnd_meetings_per_week": number,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_self_approval"?: boolean,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": string,"npd_start_rule"?: string,"owner_id": string,"rnd_meetings_per_week"?: number,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "allow_self_approval"?: boolean,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"npd_start_rule"?: string,"owner_id"?: string,"rnd_meetings_per_week"?: number,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"deleted_at": string | null,"email": string,"full_name": string,"id": string,"job_title": string | null,"owner_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"email": string,"full_name"?: string,"id": string,"job_title"?: string | null,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"job_title"?: string | null,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"project_dependencies": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"depends_on_id": string,"id": string,"owner_id": string,"project_id": string,"server_seq": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"depends_on_id": string,"id"?: string,"owner_id": string,"project_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"depends_on_id"?: string,"id"?: string,"owner_id"?: string,"project_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_dependencies_depends_on_id_fkey"
      columns: ["depends_on_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_dependencies_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_members": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"org_id": string,"owner_id": string,"project_id": string,"role": string,"server_seq": number,"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"org_id": string,"owner_id": string,"project_id": string,"role"?: string,"server_seq"?: number,"updated_at"?: string,"user_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"org_id"?: string,"owner_id"?: string,"project_id"?: string,"role"?: string,"server_seq"?: number,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_members_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_members_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"project_milestones": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"done_at": string | null,"due_date": string | null,"id": string,"is_done": boolean,"owner_id": string,"project_id": string,"server_seq": number,"sort_order": number,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"done_at"?: string | null,"due_date"?: string | null,"id"?: string,"is_done"?: boolean,"owner_id": string,"project_id": string,"server_seq"?: number,"sort_order"?: number,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"done_at"?: string | null,"due_date"?: string | null,"id"?: string,"is_done"?: boolean,"owner_id"?: string,"project_id"?: string,"server_seq"?: number,"sort_order"?: number,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_milestones_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "budget_minor": number | null,"color": string,"created_at": string,"currency": string | null,"deadline": string | null,"deleted_at": string | null,"description": string | null,"id": string,"name": string,"objective": string | null,"org_id": string | null,"owner_id": string,"priority": Database["public"]['Enums']["task_priority"],"project_owner_id": string | null,"server_seq": number,"start_date": string | null,"status": Database["public"]['Enums']["project_status"],"updated_at": string,"version": number,"workspace": Database["public"]['Enums']["workspace_kind"]
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_minor"?: number | null,"color"?: string,"created_at"?: string,"currency"?: string | null,"deadline"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"name": string,"objective"?: string | null,"org_id"?: string | null,"owner_id": string,"priority"?: Database["public"]['Enums']["task_priority"],"project_owner_id"?: string | null,"server_seq"?: number,"start_date"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Update: {
                    "budget_minor"?: number | null,"color"?: string,"created_at"?: string,"currency"?: string | null,"deadline"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"objective"?: string | null,"org_id"?: string | null,"owner_id"?: string,"priority"?: Database["public"]['Enums']["task_priority"],"project_owner_id"?: string | null,"server_seq"?: number,"start_date"?: string | null,"status"?: Database["public"]['Enums']["project_status"],"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"push_tokens": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"owner_id": string,"platform": string,"server_seq": number,"token": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id": string,"platform": string,"server_seq"?: number,"token": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id"?: string,"platform"?: string,"server_seq"?: number,"token"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"reading_sessions": {
                  Row: {
                    "book_id": string,"created_at": string,"deleted_at": string | null,"id": string,"minutes": number | null,"owner_id": string,"pages_read": number,"server_seq": number,"session_date": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "book_id": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"minutes"?: number | null,"owner_id": string,"pages_read": number,"server_seq"?: number,"session_date"?: string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "book_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"minutes"?: number | null,"owner_id"?: string,"pages_read"?: number,"server_seq"?: number,"session_date"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_sessions_book_id_fkey"
      columns: ["book_id"]
isOneToOne: false
      referencedRelation: "books"
      referencedColumns: ["id"]
    }
                  ]
                },"savings_goals": {
                  Row: {
                    "created_at": string,"currency": string,"deleted_at": string | null,"id": string,"name": string,"owner_id": string,"server_seq": number,"target_date": string | null,"target_minor": number,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"currency": string,"deleted_at"?: string | null,"id"?: string,"name": string,"owner_id": string,"server_seq"?: number,"target_date"?: string | null,"target_minor": number,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"owner_id"?: string,"server_seq"?: number,"target_date"?: string | null,"target_minor"?: number,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"stock_items": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"item_kind": string,"item_name": string,"org_id": string,"owner_id": string,"project_id": string | null,"qty_available": number,"server_seq": number,"sku": string | null,"unit": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"item_kind": string,"item_name": string,"org_id": string,"owner_id": string,"project_id"?: string | null,"qty_available"?: number,"server_seq"?: number,"sku"?: string | null,"unit": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"item_kind"?: string,"item_name"?: string,"org_id"?: string,"owner_id"?: string,"project_id"?: string | null,"qty_available"?: number,"server_seq"?: number,"sku"?: string | null,"unit"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_items_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    }
                  ]
                },"sync_conflicts": {
                  Row: {
                    "base": Json | null,"client_patch": NonNullable<Json>,"created_at": string,"entity": string,"entity_id": string,"fields": (string)[],"id": string,"op_id": string,"owner_id": string,"resolution": string | null,"resolved_at": string | null,"server_row": NonNullable<Json>,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base"?: Json | null,"client_patch": NonNullable<Json>,"created_at"?: string,"entity": string,"entity_id": string,"fields": (string)[],"id"?: string,"op_id": string,"owner_id": string,"resolution"?: string | null,"resolved_at"?: string | null,"server_row": NonNullable<Json>,"status"?: string
                  }
                  Update: {
                    "base"?: Json | null,"client_patch"?: NonNullable<Json>,"created_at"?: string,"entity"?: string,"entity_id"?: string,"fields"?: (string)[],"id"?: string,"op_id"?: string,"owner_id"?: string,"resolution"?: string | null,"resolved_at"?: string | null,"server_row"?: NonNullable<Json>,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sync_entities": {
                  Row: {
                    "client_ops": (string)[],"name": string,"policy": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_ops"?: (string)[],"name": string,"policy": string
                  }
                  Update: {
                    "client_ops"?: (string)[],"name"?: string,"policy"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sync_operations": {
                  Row: {
                    "created_at": string,"entity": string,"entity_id": string,"op_id": string,"op_type": string,"owner_id": string,"result": NonNullable<Json>,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"entity": string,"entity_id": string,"op_id": string,"op_type": string,"owner_id": string,"result": NonNullable<Json>,"status": string
                  }
                  Update: {
                    "created_at"?: string,"entity"?: string,"entity_id"?: string,"op_id"?: string,"op_type"?: string,"owner_id"?: string,"result"?: NonNullable<Json>,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"task_categories": {
                  Row: {
                    "color": string,"created_at": string,"deleted_at": string | null,"id": string,"name": string,"owner_id": string,"server_seq": number,"updated_at": string,"version": number,"workspace": Database["public"]['Enums']["workspace_kind"]
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name": string,"owner_id": string,"server_seq"?: number,"updated_at"?: string,"version"?: number,"workspace": Database["public"]['Enums']["workspace_kind"]
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"name"?: string,"owner_id"?: string,"server_seq"?: number,"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Relationships: [
                    
                  ]
                },"task_checklist_items": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"is_done": boolean,"label": string,"owner_id": string,"server_seq": number,"sort_order": number,"task_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_done"?: boolean,"label": string,"owner_id": string,"server_seq"?: number,"sort_order"?: number,"task_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_done"?: boolean,"label"?: string,"owner_id"?: string,"server_seq"?: number,"sort_order"?: number,"task_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_checklist_items_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_collaborators": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"id": string,"owner_id": string,"server_seq": number,"task_id": string,"updated_at": string,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id": string,"server_seq"?: number,"task_id": string,"updated_at"?: string,"user_id": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"id"?: string,"owner_id"?: string,"server_seq"?: number,"task_id"?: string,"updated_at"?: string,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_collaborators_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_departments": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"department_id": string,"id": string,"owner_id": string,"server_seq": number,"task_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id": string,"id"?: string,"owner_id": string,"server_seq"?: number,"task_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"department_id"?: string,"id"?: string,"owner_id"?: string,"server_seq"?: number,"task_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_departments_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_departments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_dependencies": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"depends_on_id": string,"id": string,"owner_id": string,"server_seq": number,"task_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"depends_on_id": string,"id"?: string,"owner_id": string,"server_seq"?: number,"task_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"depends_on_id"?: string,"id"?: string,"owner_id"?: string,"server_seq"?: number,"task_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_dependencies_depends_on_id_fkey"
      columns: ["depends_on_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_dependencies_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "actual_min": number | null,"assignee_id": string | null,"category_id": string | null,"color": string | null,"completed_at": string | null,"created_at": string,"deleted_at": string | null,"description": string | null,"due_date": string | null,"duration_min": number | null,"goal_id": string | null,"id": string,"links": NonNullable<Json>,"notes": string | null,"npd_project_id": string | null,"npd_stage": number | null,"org_id": string | null,"owner_id": string,"parent_task_id": string | null,"priority": Database["public"]['Enums']["task_priority"],"project_id": string | null,"recurrence": Json | null,"reminder_at": string | null,"server_seq": number,"sort_order": number,"start_date": string | null,"start_time": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"top_priority_on": string | null,"updated_at": string,"version": number,"workspace": Database["public"]['Enums']["workspace_kind"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_min"?: number | null,"assignee_id"?: string | null,"category_id"?: string | null,"color"?: string | null,"completed_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"due_date"?: string | null,"duration_min"?: number | null,"goal_id"?: string | null,"id"?: string,"links"?: NonNullable<Json>,"notes"?: string | null,"npd_project_id"?: string | null,"npd_stage"?: number | null,"org_id"?: string | null,"owner_id": string,"parent_task_id"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"project_id"?: string | null,"recurrence"?: Json | null,"reminder_at"?: string | null,"server_seq"?: number,"sort_order"?: number,"start_date"?: string | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"top_priority_on"?: string | null,"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Update: {
                    "actual_min"?: number | null,"assignee_id"?: string | null,"category_id"?: string | null,"color"?: string | null,"completed_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description"?: string | null,"due_date"?: string | null,"duration_min"?: number | null,"goal_id"?: string | null,"id"?: string,"links"?: NonNullable<Json>,"notes"?: string | null,"npd_project_id"?: string | null,"npd_stage"?: number | null,"org_id"?: string | null,"owner_id"?: string,"parent_task_id"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"project_id"?: string | null,"recurrence"?: Json | null,"reminder_at"?: string | null,"server_seq"?: number,"sort_order"?: number,"start_date"?: string | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"top_priority_on"?: string | null,"updated_at"?: string,"version"?: number,"workspace"?: Database["public"]['Enums']["workspace_kind"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "task_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_npd_fk"
      columns: ["npd_project_id"]
isOneToOne: false
      referencedRelation: "npd_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_parent_task_id_fkey"
      columns: ["parent_task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "account_id": string,"amount_minor": number,"category": string,"created_at": string,"currency": string,"deleted_at": string | null,"id": string,"kind": string,"note": string | null,"occurred_on": string,"owner_id": string,"savings_goal_id": string | null,"server_seq": number,"transfer_account_id": string | null,"transfer_amount_minor": number | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount_minor": number,"category": string,"created_at"?: string,"currency": string,"deleted_at"?: string | null,"id"?: string,"kind": string,"note"?: string | null,"occurred_on"?: string,"owner_id": string,"savings_goal_id"?: string | null,"server_seq"?: number,"transfer_account_id"?: string | null,"transfer_amount_minor"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "account_id"?: string,"amount_minor"?: number,"category"?: string,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"id"?: string,"kind"?: string,"note"?: string | null,"occurred_on"?: string,"owner_id"?: string,"savings_goal_id"?: string | null,"server_seq"?: number,"transfer_account_id"?: string | null,"transfer_amount_minor"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_savings_goal_id_fkey"
      columns: ["savings_goal_id"]
isOneToOne: false
      referencedRelation: "savings_goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_transfer_account_id_fkey"
      columns: ["transfer_account_id"]
isOneToOne: false
      referencedRelation: "financial_accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_expenses": {
                  Row: {
                    "amount_minor": number,"category": string,"created_at": string,"currency": string,"deleted_at": string | null,"description": string | null,"id": string,"owner_id": string,"server_seq": number,"spent_on": string,"trip_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_minor": number,"category"?: string,"created_at"?: string,"currency": string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"owner_id": string,"server_seq"?: number,"spent_on"?: string,"trip_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "amount_minor"?: number,"category"?: string,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"owner_id"?: string,"server_seq"?: number,"spent_on"?: string,"trip_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_expenses_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_items": {
                  Row: {
                    "confirmation_code": string | null,"created_at": string,"day_date": string | null,"deleted_at": string | null,"id": string,"is_done": boolean,"kind": string,"location": string | null,"notes": string | null,"owner_id": string,"server_seq": number,"sort_order": number,"start_time": string | null,"title": string,"trip_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmation_code"?: string | null,"created_at"?: string,"day_date"?: string | null,"deleted_at"?: string | null,"id"?: string,"is_done"?: boolean,"kind"?: string,"location"?: string | null,"notes"?: string | null,"owner_id": string,"server_seq"?: number,"sort_order"?: number,"start_time"?: string | null,"title": string,"trip_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "confirmation_code"?: string | null,"created_at"?: string,"day_date"?: string | null,"deleted_at"?: string | null,"id"?: string,"is_done"?: boolean,"kind"?: string,"location"?: string | null,"notes"?: string | null,"owner_id"?: string,"server_seq"?: number,"sort_order"?: number,"start_time"?: string | null,"title"?: string,"trip_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trip_packing_items": {
                  Row: {
                    "category": string | null,"created_at": string,"deleted_at": string | null,"id": string,"is_packed": boolean,"label": string,"owner_id": string,"quantity": number,"server_seq": number,"trip_id": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_packed"?: boolean,"label": string,"owner_id": string,"quantity"?: number,"server_seq"?: number,"trip_id": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "category"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"is_packed"?: boolean,"label"?: string,"owner_id"?: string,"quantity"?: number,"server_seq"?: number,"trip_id"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "trip_packing_items_trip_id_fkey"
      columns: ["trip_id"]
isOneToOne: false
      referencedRelation: "trips"
      referencedColumns: ["id"]
    }
                  ]
                },"trips": {
                  Row: {
                    "accommodation": string | null,"budget_minor": number | null,"companions": (string)[],"country": string | null,"created_at": string,"currency": string,"deleted_at": string | null,"description": string | null,"destination": string,"end_date": string,"id": string,"notes": string | null,"owner_id": string,"server_seq": number,"start_date": string,"title": string,"transportation": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accommodation"?: string | null,"budget_minor"?: number | null,"companions"?: (string)[],"country"?: string | null,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"destination": string,"end_date": string,"id"?: string,"notes"?: string | null,"owner_id": string,"server_seq"?: number,"start_date": string,"title": string,"transportation"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "accommodation"?: string | null,"budget_minor"?: number | null,"companions"?: (string)[],"country"?: string | null,"created_at"?: string,"currency"?: string,"deleted_at"?: string | null,"description"?: string | null,"destination"?: string,"end_date"?: string,"id"?: string,"notes"?: string | null,"owner_id"?: string,"server_seq"?: number,"start_date"?: string,"title"?: string,"transportation"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"unit_conversions": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"factor": number,"from_unit": string,"id": string,"item_name": string | null,"org_id": string,"owner_id": string,"server_seq": number,"to_unit": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"factor": number,"from_unit": string,"id"?: string,"item_name"?: string | null,"org_id": string,"owner_id": string,"server_seq"?: number,"to_unit": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"factor"?: number,"from_unit"?: string,"id"?: string,"item_name"?: string | null,"org_id"?: string,"owner_id"?: string,"server_seq"?: number,"to_unit"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_conversions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"user_settings": {
                  Row: {
                    "base_currency": string,"created_at": string,"dashboard_layout": NonNullable<Json>,"deleted_at": string | null,"id": string,"notification_prefs": NonNullable<Json>,"owner_id": string,"reading_targets": NonNullable<Json>,"server_seq": number,"theme": string,"timezone": string,"updated_at": string,"version": number,"week_start": number
                  }
                  ComputedFields: never
                  Insert: {
                    "base_currency"?: string,"created_at"?: string,"dashboard_layout"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"notification_prefs"?: NonNullable<Json>,"owner_id": string,"reading_targets"?: NonNullable<Json>,"server_seq"?: number,"theme"?: string,"timezone"?: string,"updated_at"?: string,"version"?: number,"week_start"?: number
                  }
                  Update: {
                    "base_currency"?: string,"created_at"?: string,"dashboard_layout"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: string,"notification_prefs"?: NonNullable<Json>,"owner_id"?: string,"reading_targets"?: NonNullable<Json>,"server_seq"?: number,"theme"?: string,"timezone"?: string,"updated_at"?: string,"version"?: number,"week_start"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"assert_same_owner":
{ Args: { "p_id": string,"p_owner": string,"p_table": unknown }; Returns: undefined
                           },
"attach_audit":
{ Args: { "tbl": unknown }; Returns: undefined
                           },
"attach_private":
{ Args: { "tbl": unknown }; Returns: undefined
                           },
"attach_sync":
{ Args: { "tbl": unknown }; Returns: undefined
                           },
"automation_enabled":
{ Args: { "p_kind": string,"p_org": string }; Returns: boolean
                           },
"can_govern_npd":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_manage_task":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_read_entity":
{ Args: { "p_id": string,"p_type": string }; Returns: boolean
                           },
"can_read_meeting":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_read_npd":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_read_project":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_read_storage_object":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_read_task":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_write_npd":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_write_project":
{ Args: { "p_id": string }; Returns: boolean
                           },
"has_org_role":
{ Args: { "p_org": string,"p_roles": (Database["public"]['Enums']["org_role"])[] }; Returns: boolean
                           },
"is_org_admin":
{ Args: { "p_org": string }; Returns: boolean
                           },
"is_org_member":
{ Args: { "p_org": string }; Returns: boolean
                           },
"log_automation":
{ Args: { "p_details": Json,"p_id": string,"p_kind": string,"p_org": string,"p_status": string,"p_type": string }; Returns: undefined
                           },
"my_department_ids":
{ Args: { "p_org": string }; Returns: (string)[]
                           },
"notify":
{ Args: { "p_body": string,"p_entity_id": string,"p_entity_type": string,"p_kind": string,"p_org": string,"p_recipient": string,"p_title": string }; Returns: undefined
                           },
"npd_advance_stage":
{ Args: { "p_project": string }; Returns: number
                           },
"npd_enter_stage":
{ Args: { "p": Omit<Database["public"]['Tables']["npd_projects"]['Row'], Database["public"]['Tables']["npd_projects"]['ComputedFields']>,"p_stage": number }; Returns: undefined
                           },
"npd_gate_blockers":
{ Args: { "p_project": string }; Returns: (string)[]
                           },
"npd_recipients":
{ Args: { "p_project": string }; Returns: string[]
                           },
"org_role_of":
{ Args: { "p_org": string }; Returns: Database["public"]['Enums']["org_role"]
                           },
"run_approval_escalations":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_overdue_sweep":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"seed_org_defaults":
{ Args: { "p_org": string,"p_owner": string }; Returns: undefined
                           },
"sync_pull":
{ Args: { "p_cursor"?: number,"p_limit"?: number }; Returns: Json
                           },
"sync_push":
{ Args: { "p_ops": Json }; Returns: Json
                           },
"sync_visible_ids":
{ Args: { "p_entity": string }; Returns: (string)[]
                           },
"sync_writable_columns":
{ Args: { "p_entity": string }; Returns: (string)[]
                           }
          }
          Enums: {
            "goal_category": "career"|"financial"|"family"|"health"|"fitness"|"education"|"religion"|"personal_development"|"travel"|"other","goal_status": "not_started"|"active"|"completed"|"paused"|"cancelled","member_status": "active"|"suspended","mood": "excellent"|"good"|"normal"|"bad"|"very_bad","org_role": "owner"|"manager"|"project_manager"|"department_collaborator"|"team_member"|"viewer","project_status": "planning"|"active"|"on_hold"|"completed"|"cancelled","task_priority": "urgent"|"high"|"medium"|"low","task_status": "backlog"|"todo"|"in_progress"|"waiting"|"under_review"|"completed"|"cancelled","workspace_kind": "personal"|"work"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "goal_category": ["career", "financial", "family", "health", "fitness", "education", "religion", "personal_development", "travel", "other"],"goal_status": ["not_started", "active", "completed", "paused", "cancelled"],"member_status": ["active", "suspended"],"mood": ["excellent", "good", "normal", "bad", "very_bad"],"org_role": ["owner", "manager", "project_manager", "department_collaborator", "team_member", "viewer"],"project_status": ["planning", "active", "on_hold", "completed", "cancelled"],"task_priority": ["urgent", "high", "medium", "low"],"task_status": ["backlog", "todo", "in_progress", "waiting", "under_review", "completed", "cancelled"],"workspace_kind": ["personal", "work"]
          }
        }
} as const
