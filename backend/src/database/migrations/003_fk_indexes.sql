-- Covering indexes for foreign key columns

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_admin_id ON public.admin_audit_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_id ON public.admin_sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_mining_sessions_active_rocket_id ON public.mining_sessions(active_rocket_id);
CREATE INDEX IF NOT EXISTS idx_mining_settlements_rocket_id ON public.mining_settlements(rocket_id);
CREATE INDEX IF NOT EXISTS idx_referral_events_referral_id ON public.referral_events(referral_id);
CREATE INDEX IF NOT EXISTS idx_rocket_purchases_rocket_id ON public.rocket_purchases(rocket_id);
CREATE INDEX IF NOT EXISTS idx_user_rockets_rocket_id ON public.user_rockets(rocket_id);
CREATE INDEX IF NOT EXISTS idx_verification_records_deposit_id ON public.verification_records(deposit_id);
