CREATE OR REPLACE FUNCTION public.limitar_solicitacoes_por_anuncio()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _solicitacoes_recentes integer;
BEGIN
  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.imovel_id::text),
    hashtext(NEW.solicitante_id::text)
  );

  NEW.created_at := now();

  IF EXISTS (
    SELECT 1
    FROM public.solicitacoes
    WHERE imovel_id = NEW.imovel_id
      AND solicitante_id = NEW.solicitante_id
      AND status = 'pendente'
  ) THEN
    RAISE EXCEPTION 'Você já possui uma solicitação pendente para este anúncio.';
  END IF;

  SELECT count(*) INTO _solicitacoes_recentes
  FROM public.solicitacoes
  WHERE imovel_id = NEW.imovel_id
    AND solicitante_id = NEW.solicitante_id
    AND created_at >= now() - interval '7 days';

  IF _solicitacoes_recentes >= 3 THEN
    RAISE EXCEPTION 'Limite de 3 solicitações por anúncio em 7 dias atingido. Tente novamente quando uma das solicitações sair do período.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS limitar_solicitacoes_por_anuncio ON public.solicitacoes;
CREATE TRIGGER limitar_solicitacoes_por_anuncio
  BEFORE INSERT ON public.solicitacoes
  FOR EACH ROW EXECUTE FUNCTION public.limitar_solicitacoes_por_anuncio();

CREATE OR REPLACE FUNCTION public.telefone_contato_da_sessao(_alvo uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.telefone_contato_autorizado(_alvo, auth.uid())
  WHERE auth.uid() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.contato_imovel_da_sessao(_imovel uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.contato_imovel_autorizado(_imovel, auth.uid())
  WHERE auth.uid() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.recusar_solicitacao(_solicitacao uuid, _usuario uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _imovel uuid;
  _status public.status_solicitacao;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _usuario THEN
    RAISE EXCEPTION 'Sem permissão para recusar esta solicitação.';
  END IF;

  SELECT imovel_id, status INTO _imovel, _status
  FROM public.solicitacoes
  WHERE id = _solicitacao
  FOR UPDATE;

  IF NOT FOUND OR NOT EXISTS (
    SELECT 1
    FROM public.imoveis
    WHERE id = _imovel AND proprietario_id = _usuario
  ) THEN
    RAISE EXCEPTION 'Solicitação não encontrada.';
  END IF;

  IF _status <> 'pendente' THEN
    RAISE EXCEPTION 'Essa solicitação já foi respondida.';
  END IF;

  UPDATE public.solicitacoes
  SET status = 'recusada', updated_at = now()
  WHERE id = _solicitacao;
END;
$$;

REVOKE ALL ON FUNCTION public.telefone_contato_da_sessao(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.contato_imovel_da_sessao(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.recusar_solicitacao(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.telefone_contato_da_sessao(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.contato_imovel_da_sessao(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.recusar_solicitacao(uuid, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
