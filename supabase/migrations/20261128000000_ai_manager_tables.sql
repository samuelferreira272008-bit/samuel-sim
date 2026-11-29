-- AI Platform Manager: Copilot policies, external agent API/MCP keys, audit ledger, and poster storage bucket

ALTER TABLE public.ai_settings
  ADD COLUMN IF NOT EXISTS publishing_mode TEXT NOT NULL DEFAULT 'draft' CHECK (publishing_mode IN ('draft', 'auto_publish')),
  ADD COLUMN IF NOT EXISTS brand_voice TEXT NOT NULL DEFAULT 'Direto, em 1.ª pessoa (Samuel Simão), prático e sem rodeios, em português acessível.',
  ADD COLUMN IF NOT EXISTS allowed_scopes JSONB NOT NULL DEFAULT '["blog","repo","products","businesses","operations","posters"]'::jsonb;

CREATE TABLE IF NOT EXISTS public.ai_agent_keys (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  token_prefix TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  scopes JSONB NOT NULL DEFAULT '["blog:write","repo:write","products:write","businesses:write","posters:write","operations:read"]'::jsonb,
  can_publish_directly BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_agent_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage ai_agent_keys" ON public.ai_agent_keys;
CREATE POLICY "Admins manage ai_agent_keys"
  ON public.ai_agent_keys
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_ai_agent_keys_hash ON public.ai_agent_keys(token_hash) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.ai_action_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('copilot', 'mcp', 'rest_api')),
  actor_label TEXT NOT NULL DEFAULT 'Admin Copiloto',
  actor_user_id UUID,
  agent_key_id UUID REFERENCES public.ai_agent_keys(id) ON DELETE SET NULL,
  tool_name TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  status TEXT NOT NULL DEFAULT 'executed' CHECK (status IN ('draft', 'published', 'executed', 'failed', 'discarded')),
  summary TEXT,
  input_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_action_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage ai_action_logs" ON public.ai_action_logs;
CREATE POLICY "Admins manage ai_action_logs"
  ON public.ai_action_logs
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_ai_action_logs_created ON public.ai_action_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_action_logs_entity ON public.ai_action_logs(entity_type, entity_id);

-- Public storage bucket for AI-generated editorial posters and covers
INSERT INTO storage.buckets (id, name, public)
VALUES ('ai-posters', 'ai-posters', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "AI posters are publicly readable" ON storage.objects;
CREATE POLICY "AI posters are publicly readable"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'ai-posters');

DROP POLICY IF EXISTS "Admins upload AI posters" ON storage.objects;
CREATE POLICY "Admins upload AI posters"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ai-posters' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins update AI posters" ON storage.objects;
CREATE POLICY "Admins update AI posters"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'ai-posters' AND public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete AI posters" ON storage.objects;
CREATE POLICY "Admins delete AI posters"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'ai-posters' AND public.has_role(auth.uid(), 'admin'));
