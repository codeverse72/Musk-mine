-- Immutability protections & atomic PostgreSQL helper functions

CREATE OR REPLACE FUNCTION public.prevent_financial_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'financial_ledger is append-only; updates and deletes are prohibited';
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_financial_ledger_mutation ON public.financial_ledger;
CREATE TRIGGER trg_prevent_financial_ledger_mutation
BEFORE UPDATE OR DELETE ON public.financial_ledger
FOR EACH ROW
EXECUTE FUNCTION public.prevent_financial_ledger_mutation();

-- Atomic ledger entry helper callable via Supabase service_role / backend SQL transactions
CREATE OR REPLACE FUNCTION public.fn_append_ledger_entry(
  p_user_id UUID,
  p_transaction_type TEXT,
  p_asset TEXT,
  p_amount NUMERIC,
  p_direction TEXT,
  p_balance_before NUMERIC,
  p_balance_after NUMERIC,
  p_related_order_id TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.financial_ledger (
    user_id, transaction_type, asset, amount, direction,
    balance_before, balance_after, related_order_id, idempotency_key, metadata
  ) VALUES (
    p_user_id, p_transaction_type, p_asset, p_amount, p_direction,
    p_balance_before, p_balance_after, p_related_order_id, p_idempotency_key, COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_append_ledger_entry(UUID, TEXT, TEXT, NUMERIC, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_append_ledger_entry(UUID, TEXT, TEXT, NUMERIC, TEXT, NUMERIC, NUMERIC, TEXT, TEXT, JSONB) TO service_role;
