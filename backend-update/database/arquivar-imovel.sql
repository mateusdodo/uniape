ALTER TABLE public.imoveis
  ADD COLUMN IF NOT EXISTS imovel_pai_id uuid REFERENCES public.imoveis(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS criado_por uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

DROP POLICY IF EXISTS "Proprietario remove seus imoveis" ON public.imoveis;
REVOKE DELETE ON public.imoveis FROM authenticated;

CREATE OR REPLACE FUNCTION public.bloquear_moradia_em_imovel_inativo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _status public.status_imovel;
BEGIN
  SELECT status INTO _status
  FROM public.imoveis
  WHERE id = NEW.imovel_id
  FOR SHARE;

  IF _status = 'inativo' THEN
    RAISE EXCEPTION 'Este anúncio foi removido e não aceita novas moradias.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS moradia_imovel_ativo ON public.moradias;
CREATE TRIGGER moradia_imovel_ativo
  BEFORE INSERT ON public.moradias
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_moradia_em_imovel_inativo();

CREATE OR REPLACE FUNCTION public.bloquear_arquivamento_com_moradores()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'inativo' AND OLD.status <> 'inativo'
     AND (
       EXISTS (
         SELECT 1
         FROM public.moradias
         WHERE imovel_id = OLD.id AND status <> 'encerrada'
       )
       OR EXISTS (
         SELECT 1
         FROM public.imoveis filho
         JOIN public.moradias m ON m.imovel_id = filho.id
         WHERE filho.imovel_pai_id = OLD.id AND m.status <> 'encerrada'
       )
     ) THEN
      RAISE EXCEPTION 'Encerre a moradia antes de remover o anúncio.';
  END IF;

  IF NEW.status = 'inativo' AND OLD.status <> 'inativo' THEN
    UPDATE public.imoveis
    SET status = 'inativo', aceita_solicitacoes = false, updated_at = now()
    WHERE imovel_pai_id = OLD.id AND status <> 'inativo';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS imovel_sem_moradores_ao_arquivar ON public.imoveis;
CREATE TRIGGER imovel_sem_moradores_ao_arquivar
  BEFORE UPDATE OF status ON public.imoveis
  FOR EACH ROW EXECUTE FUNCTION public.bloquear_arquivamento_com_moradores();

CREATE OR REPLACE FUNCTION public.arquivar_imovel(_imovel uuid, _proprietario uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _proprietario THEN
    RAISE EXCEPTION 'Sem permissão para remover este anúncio.';
  END IF;

  PERFORM 1
  FROM public.imoveis
  WHERE id = _imovel
    AND (
      proprietario_id = _proprietario
      OR (imovel_pai_id IS NOT NULL AND criado_por = _proprietario)
    )
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Imóvel não encontrado.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.moradias
    WHERE imovel_id = _imovel AND status <> 'encerrada'
  ) OR EXISTS (
    SELECT 1
    FROM public.imoveis filho
    JOIN public.moradias m ON m.imovel_id = filho.id
    WHERE filho.imovel_pai_id = _imovel AND m.status <> 'encerrada'
  ) THEN
    RAISE EXCEPTION 'Encerre a moradia antes de remover o anúncio.';
  END IF;

  UPDATE public.imoveis
  SET status = 'inativo', aceita_solicitacoes = false, updated_at = now()
  WHERE imovel_pai_id = _imovel AND status <> 'inativo';

  UPDATE public.imoveis
  SET status = 'inativo', aceita_solicitacoes = false, updated_at = now()
  WHERE id = _imovel
    AND (
      proprietario_id = _proprietario
      OR (imovel_pai_id IS NOT NULL AND criado_por = _proprietario)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.criar_anuncio_quarto_compartilhado(
  _imovel_pai uuid,
  _criado_por uuid,
  _titulo text,
  _descricao text,
  _preco_mensal numeric,
  _comodidades text[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _pai public.imoveis%ROWTYPE;
  _novo_imovel uuid;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _criado_por THEN
    RAISE EXCEPTION 'Sem permissão para criar este anúncio.';
  END IF;

  SELECT * INTO _pai
  FROM public.imoveis
  WHERE id = _imovel_pai
    AND moradores_podem_recrutar
    AND status <> 'inativo'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'O proprietário não autorizou anúncios de moradores neste imóvel.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.moradia_moradores mm ON mm.morador_id = p.id
    JOIN public.moradias m ON m.id = mm.moradia_id
    WHERE p.id = _criado_por
      AND p.tipo_conta = 'comum'
      AND m.imovel_id = _imovel_pai
      AND m.status <> 'encerrada'
  ) THEN
    RAISE EXCEPTION 'Somente um inquilino atual deste imóvel pode criar o anúncio.';
  END IF;

  IF _preco_mensal <= 0
     OR length(_descricao) > 2000
     OR left(_titulo, length('Quarto compartilhado em ' || _pai.bairro))
        <> ('Quarto compartilhado em ' || _pai.bairro) THEN
    RAISE EXCEPTION 'Os dados do anúncio compartilhado são inválidos.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.imoveis
    WHERE imovel_pai_id = _imovel_pai
      AND criado_por = _criado_por
      AND status <> 'inativo'
  ) THEN
    RAISE EXCEPTION 'Você já possui um anúncio ativo para este imóvel.';
  END IF;

  INSERT INTO public.imoveis (
    proprietario_id, criado_por, imovel_pai_id, titulo, descricao, tipo,
    preco_mensal, quartos, vagas_total, vagas_disponiveis, bairro, endereco,
    proximidade, comodidades, fotos, status, aceita_solicitacoes,
    moradores_podem_recrutar, whatsapp_grupo_url, contato_whatsapp, ocupado,
    latitude, longitude, parada_ida_nome, parada_ida_minutos,
    parada_volta_nome, parada_volta_minutos, transporte_fonte
  )
  VALUES (
    _pai.proprietario_id, _criado_por, _pai.id, _titulo, _descricao,
    'quarto_compartilhado', _preco_mensal, 1, 1, 1, _pai.bairro, _pai.endereco,
    _pai.proximidade, COALESCE(_comodidades, '{}'), _pai.fotos, 'disponivel',
    true, false, _pai.whatsapp_grupo_url, _pai.contato_whatsapp, false,
    _pai.latitude, _pai.longitude, _pai.parada_ida_nome, _pai.parada_ida_minutos,
    _pai.parada_volta_nome, _pai.parada_volta_minutos, _pai.transporte_fonte
  )
  RETURNING id INTO _novo_imovel;

  RETURN _novo_imovel;
END;
$$;

CREATE OR REPLACE FUNCTION public.aceitar_solicitacao(
  _solicitacao uuid,
  _usuario uuid,
  _whatsapp_url text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _sol public.solicitacoes%ROWTYPE;
  _imovel public.imoveis%ROWTYPE;
  _moradia uuid;
  _moradores uuid[];
BEGIN
  IF auth.uid() IS NULL OR auth.uid() <> _usuario THEN
    RAISE EXCEPTION 'Sem permissão para aceitar esta solicitação.';
  END IF;

  SELECT * INTO _sol
  FROM public.solicitacoes
  WHERE id = _solicitacao
  FOR UPDATE;
  IF NOT FOUND OR _sol.status <> 'pendente' THEN
    RAISE EXCEPTION 'Essa solicitação já foi respondida.';
  END IF;

  SELECT * INTO _imovel
  FROM public.imoveis
  WHERE id = _sol.imovel_id
  FOR UPDATE;
  IF NOT FOUND OR _imovel.proprietario_id <> _usuario THEN
    RAISE EXCEPTION 'Solicitação não encontrada.';
  END IF;
  IF _imovel.status = 'inativo' OR NOT _imovel.aceita_solicitacoes THEN
    RAISE EXCEPTION 'Este anúncio não aceita solicitações.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.moradias
    WHERE imovel_id = _imovel.id AND status <> 'encerrada'
  ) THEN
    RAISE EXCEPTION 'Este imóvel já possui uma moradia ativa.';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT membro_id
    FROM (
      SELECT _sol.solicitante_id AS membro_id
      UNION
      SELECT gm.usuario_id
      FROM public.grupo_membros gm
      WHERE _sol.grupo_id IS NOT NULL AND gm.grupo_id = _sol.grupo_id
    ) AS integrantes
  ) INTO _moradores;

  INSERT INTO public.moradias (
    imovel_id, grupo_id, responsavel_id, proprietario_id, whatsapp_url
  )
  VALUES (
    _imovel.id, _sol.grupo_id, _sol.solicitante_id, _usuario, _whatsapp_url
  )
  RETURNING id INTO _moradia;

  INSERT INTO public.moradia_moradores (moradia_id, morador_id)
  SELECT _moradia, integrante FROM unnest(_moradores) AS u(integrante);

  UPDATE public.solicitacoes SET status = 'aceita' WHERE id = _sol.id;
  UPDATE public.imoveis SET ocupado = true WHERE id = _imovel.id;
  UPDATE public.profiles SET status_moradia = 'morando' WHERE id = ANY(_moradores);
END;
$$;

REVOKE ALL ON FUNCTION public.arquivar_imovel(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.aceitar_solicitacao(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.criar_anuncio_quarto_compartilhado(uuid, uuid, text, text, numeric, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arquivar_imovel(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aceitar_solicitacao(uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.criar_anuncio_quarto_compartilhado(uuid, uuid, text, text, numeric, text[]) TO authenticated;

GRANT SELECT (imovel_pai_id) ON public.imoveis TO anon, authenticated;
GRANT SELECT (criado_por) ON public.imoveis TO authenticated;

NOTIFY pgrst, 'reload schema';
