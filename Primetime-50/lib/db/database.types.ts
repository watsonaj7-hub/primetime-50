import type { Reading } from "@/lib/measurements";
// Foundation public-schema contract, aligned with the versioned SQL migrations.
// Regenerate the complete Supabase schema with pnpm db:types once a local stack is available.
import { type Json } from "@/lib/types";

export type RecoveryNote = { exercise_name: string; feeling: string; session_note: string; exercise_note: string; created_at: string };
type RecoveryRow = RecoveryNote & { user_id: string; session_id: string };
type PauseRow = {user_id:string;slot:string;plan_id:string|null;token:string;snapshot:Json};
type WeekRow = { user_id:string; plan_id:string; sessions:Json; completed:string[] };
type ReadinessRow = { user_id: string; logged_on: string; sleep: string; energy: string; soreness: string; discomfort: boolean };
type ProfileRow = {
  id: string; user_id: string; role: "user" | "admin";
  display_name: string | null; date_of_birth: string | null; sex: string | null;
  unit_system: string; created_at: string; updated_at: string;
  height_cm: number | null; weight_kg: number | null; waist_cm: number | null;
  fitness_level: string | null; primary_goal: string | null; daily_activity:string|null; secondary_goal: string | null;
  training_days_per_week: number | null; preferred_session_minutes: number | null;
  training_location: string | null; reviewed_context_revision: number; onboarding_completed_at: string | null;
};
type HealthRow = { user_id: string; status: string; restrictions: string[]; notes: string; updated_at: string };
type EquipmentRow = { user_id: string; equipment_type: string };
type DraftRow = { user_id: string; draft_json: Json; updated_at: string };
type WorkoutLogRow = { id: string; catalogue_version_id: string | null; user_id: string; workout_day_id: string | null; performed_at: string; completed: boolean; completed_at: string | null; record_mode: string | null; record_timezone: string | null; prescription_snapshot: Json | null; revision: number; created_at: string; updated_at: string; duration_minutes: number | null; perceived_effort: number | null; pain_notes: string | null };
type SetLogRow = { id: string; user_id: string; workout_log_id: string; workout_exercise_id: string | null; exercise_key: string | null; exercise_name: string | null; set_number: number; reps: number | null; weight: number | null; rpe: number | null; rest_seconds: number | null; created_at: string };
type Table<Row, Insert> = { Row: Row; Insert: Insert; Update: Partial<Insert>; Relationships: [] };
export type Database = {
  public: {
    Tables: {
      step_days: Table<import("@/lib/steps").StepDay & {user_id:string},{user_id:string;day:string;manual?:number|null;tracked?:number;source?:string;received_at?:string}>;
      step_goals: Table<{user_id:string;goal:number},{user_id:string;goal:number}>;
      step_links: Table<{user_id:string;provider:string;zone:string;expires_at:string;last_sync:string|null},never>;
      body_metrics: Table<Reading & {user_id:string;lean_mass_kg:number|null;step_count:number|null;sleep_minutes:number|null;recovery_score:number|null},Omit<Reading,"updated_at"> & {user_id:string}>;
      weight_targets: Table<{user_id:string;target_kg:number},{user_id:string;target_kg:number}>;
      paused_sessions: Table<PauseRow, PauseRow>;
      training_weeks: Table<WeekRow, WeekRow>;
      recovery_notes: Table<RecoveryRow, Omit<RecoveryRow,"created_at">>;
      daily_readiness: Table<ReadinessRow, ReadinessRow>;
      generated_budget_guard: Table<{ id: boolean; revision: number }, never>;
      generated_workout_policies: Table<{ id: string; rule_version: string; status: string; reviewer_name: string | null; reviewer_role: string | null; approved_at: string | null; source_uri: string; eligible_contexts: Json; rules: Json }, never>;
      generated_provider_activations: Table<{ id: string; status: string; reviewer_name: string | null; reviewer_role: string | null; approved_at: string | null; model: string; price_review_reference: string; reserve_microusd: number; daily_budget_microusd: number; user_daily_calls: number; min_interval_seconds: number }, never>;
      generated_workout_requests: Table<{ user_id: string; request_id: string; policy_version_id: string; activation_id: string; context_revision: number; context: Json; reserved_microusd: number; created_at: string; state: string }, never>;
      generated_workout_plans: Table<{ id: string; user_id: string; request_id: string; policy_version_id: string; created_at: string; selection: Json; provenance: Json }, never>;
      nutrition_cards: Table<{user_id:string;slot:string;basis?:string|null;details:Json},{user_id:string;slot:string;basis?:string|null;details:Json}>;
      nutrition_entries: Table<{meal_slot:string|null;kcal:number|null;carb_tenths:number|null;fat_tenths:number|null; id:string; user_id:string; kind:string; logged_on:string; timezone:string; description:string|null; protein_tenths:number|null; water_ml:number|null; revision:number; created_at:string; updated_at:string }, never>;
      workout_logs: Table<WorkoutLogRow, { user_id: string } & Partial<WorkoutLogRow>>;
      exercise_set_logs: Omit<Table<SetLogRow, { user_id: string; workout_log_id: string; set_number: number } & Partial<SetLogRow>>, "Relationships"> & { Relationships: [{ foreignKeyName: "set_log_owner"; columns: ["user_id", "workout_log_id"]; isOneToOne: false; referencedRelation: "workout_logs"; referencedColumns: ["user_id", "id"] }] };
      profiles: Table<ProfileRow, { user_id: string } & Partial<Omit<ProfileRow, "user_id">>>;
      health_profiles: Table<HealthRow, { user_id: string; status: string } & Partial<Omit<HealthRow, "user_id" | "status">>>;
      user_equipment: Table<EquipmentRow, EquipmentRow>;
      onboarding_drafts: Table<DraftRow, { user_id: string; draft_json: Json; updated_at?: string }>;
    };
    Views: { [_ in never]: never };
    Functions: {
      pf_devices: {Args:{intent:import("@/lib/auth/device-types").DeviceIntent;target?:string};Returns:import("@/lib/auth/device-types").DeviceOverview};
      pf_session: {Args:{action:"check"|"activity"|"workout"|"logout"}; Returns:{remaining:number;absolute:number}|null};
      link_step_device: {Args:{provider_name:string;zone_name:string;key_hash:string};Returns:undefined};
      finish_training_day: { Args: {plan:string;weekday:string}; Returns:boolean };
      latest_recovery_notes: { Args: Record<string, never>; Returns: RecoveryNote[] };
      reserve_generated_workout: { Args: { owner_id: string; request_id: string }; Returns: Json };
      finish_generated_workout: { Args: { owner_id: string; request_id: string; selection: Json }; Returns: Json };
      fail_generated_workout: { Args: { owner_id: string; request_id: string }; Returns: undefined };
      nutrition_week: { Args: {start_day:string;zone_name:string}; Returns: {day:string;meals:number;kcal:number|null;protein:number;carbs:number|null;fat:number|null;water:number}[] };
      read_nutrition_day: { Args: { payload: Json }; Returns: Json };
      mutate_nutrition_record: { Args: { payload: Json }; Returns: Json };
      reviewed_workout_availability: { Args: Record<string, never>; Returns: Json };
      start_workout_record: { Args: { payload: Json }; Returns: Json };
      save_workout_record: { Args: { payload: Json }; Returns: Json };
      complete_workout_record: { Args: { payload: Json }; Returns: Json };
      save_foundation_profile: { Args: { payload: Json }; Returns: undefined };
      is_admin: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: { user_role: "user" | "admin" };
    CompositeTypes: { [_ in never]: never };
  };
};
