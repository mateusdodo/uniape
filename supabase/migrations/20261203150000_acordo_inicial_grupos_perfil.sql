CREATE OR REPLACE FUNCTION public.meu_perfil()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', p.id,
    'nome', p.nome,
    'telefone', p.telefone,
    'tipo', p.tipo,
    'tipo_conta', p.tipo_conta,
    'verificado', p.verificado,
    'documento_url', p.documento_url,
    'avatar_url', p.avatar_url,
    'status_moradia', p.status_moradia,
    'ficha_convivencia', p.ficha_convivencia
  )
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.meu_perfil() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.meu_perfil() TO authenticated;

CREATE OR REPLACE FUNCTION public.validar_solicitante()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _imovel public.imoveis%ROWTYPE;
  _lider uuid;
BEGIN
  SELECT * INTO _imovel
  FROM public.imoveis
  WHERE id = NEW.imovel_id
  FOR KEY SHARE;

  IF NOT FOUND
     OR _imovel.status = 'inativo'
     OR NOT _imovel.aceita_solicitacoes
     OR _imovel.ocupado THEN
    RAISE EXCEPTION 'Este anúncio não está disponível para solicitações.';
  END IF;

  IF _imovel.proprietario_id = NEW.solicitante_id
     OR EXISTS (
       SELECT 1
       FROM public.profiles
       WHERE id = NEW.solicitante_id AND tipo_conta = 'proprietario'
     ) THEN
    RAISE EXCEPTION 'Proprietários não enviam solicitações de moradia.';
  END IF;

  IF NEW.tipo_solicitante = 'grupo' THEN
    IF NEW.grupo_id IS NULL THEN
      RAISE EXCEPTION 'Selecione um grupo para enviar a solicitação coletiva.';
    END IF;

    SELECT lider_id INTO _lider
    FROM public.grupos
    WHERE id = NEW.grupo_id;

    IF _lider IS DISTINCT FROM NEW.solicitante_id OR NOT EXISTS (
      SELECT 1
      FROM public.grupo_membros
      WHERE grupo_id = NEW.grupo_id AND usuario_id = NEW.solicitante_id
    ) THEN
      RAISE EXCEPTION 'Somente o líder do grupo pode enviar a solicitação coletiva.';
    END IF;
  ELSIF NEW.grupo_id IS NOT NULL THEN
    RAISE EXCEPTION 'Solicitações individuais não podem incluir um grupo.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancelar_acordo_inicial(_moradia uuid, _usuario uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _moradia_row public.moradias%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _usuario THEN
    RAISE EXCEPTION 'Sem permissão para cancelar este acordo.';
  END IF;

  SELECT * INTO _moradia_row
  FROM public.moradias
  WHERE id = _moradia
  FOR UPDATE;

  IF NOT FOUND OR (
    _usuario <> _moradia_row.proprietario_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.moradia_moradores
      WHERE moradia_id = _moradia_row.id AND morador_id = _usuario
    )
  ) THEN
    RAISE EXCEPTION 'Somente o proprietário ou um morador pode cancelar o acordo.';
  END IF;

  IF _moradia_row.status = 'encerrada'
     OR _moradia_row.created_at + interval '5 days' <= now() THEN
    RAISE EXCEPTION 'O período para cancelar o acordo inicial terminou.';
  END IF;

  UPDATE public.moradias
  SET status = 'encerrada',
      fim = current_date,
      avaliacao_janela_fim = NULL,
      encerramento_pedido_por = _usuario,
      encerramento_modalidade = 'cancelamento_inicial',
      encerramento_motivo = NULL,
      contestacao = NULL,
      updated_at = now()
  WHERE id = _moradia_row.id;

  UPDATE public.solicitacoes
  SET status = 'cancelada', updated_at = now()
  WHERE imovel_id = _moradia_row.imovel_id
    AND solicitante_id = _moradia_row.responsavel_id
    AND status = 'aceita';

  UPDATE public.imoveis i
  SET ocupado = false,
      updated_at = now()
  WHERE i.id = _moradia_row.imovel_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.moradias m
      WHERE m.imovel_id = i.id AND m.status <> 'encerrada'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.excluir_grupo(_grupo uuid, _usuario uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _lider uuid;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _usuario THEN
    RAISE EXCEPTION 'Sem permissão para excluir este grupo.';
  END IF;

  SELECT lider_id INTO _lider
  FROM public.grupos
  WHERE id = _grupo
  FOR UPDATE;

  IF NOT FOUND OR _lider IS DISTINCT FROM _usuario THEN
    RAISE EXCEPTION 'Somente o líder pode excluir o grupo.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.moradias
    WHERE grupo_id = _grupo AND status <> 'encerrada'
  ) THEN
    RAISE EXCEPTION 'O grupo não pode ser excluído enquanto estiver morando em um imóvel.';
  END IF;

  UPDATE public.solicitacoes
  SET status = 'cancelada', updated_at = now()
  WHERE grupo_id = _grupo AND status IN ('pendente', 'aceita');

  DELETE FROM public.grupos WHERE id = _grupo;
END;
$$;

REVOKE ALL ON FUNCTION public.cancelar_acordo_inicial(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.excluir_grupo(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancelar_acordo_inicial(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.excluir_grupo(uuid, uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
