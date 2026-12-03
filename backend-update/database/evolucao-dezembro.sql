ALTER TABLE public.profiles ADD COLUMN ficha_convivencia jsonb NOT NULL DEFAULT '{}'::jsonb;
GRANT SELECT (ficha_convivencia) ON public.profiles TO anon, authenticated;
ALTER TABLE public.moradias ADD COLUMN encerramento_previsto_em timestamptz, ADD COLUMN encerramento_modalidade text, ADD COLUMN encerramento_motivo text, ADD COLUMN contestacao text;
ALTER TABLE public.avaliacoes ADD COLUMN ciclo integer NOT NULL DEFAULT 0, ADD COLUMN peso integer NOT NULL DEFAULT 2;
DROP INDEX IF EXISTS public.avaliacoes_unica_por_moradia;
CREATE UNIQUE INDEX avaliacoes_unica_por_ciclo ON public.avaliacoes(moradia_id,avaliador_id,avaliado_id,ciclo) WHERE moradia_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validar_ficha_convivencia() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE k text; v text;
BEGIN
 IF jsonb_typeof(NEW.ficha_convivencia)<>'object' THEN RAISE EXCEPTION 'Ficha inválida'; END IF;
 FOR k,v IN SELECT key,value FROM jsonb_each_text(NEW.ficha_convivencia) LOOP
  IF k NOT IN ('rotina','ocupacao','fumo','pets','social','bio') THEN RAISE EXCEPTION 'Campo desconhecido'; END IF;
  IF k='bio' AND length(v)>140 THEN RAISE EXCEPTION 'Bio deve ter até 140 caracteres'; END IF;
  IF k='rotina' AND v NOT IN ('diurna','noturna','variada') THEN RAISE EXCEPTION 'Rotina inválida'; END IF;
  IF k='ocupacao' AND v NOT IN ('fora','casa','misto') THEN RAISE EXCEPTION 'Ocupação inválida'; END IF;
  IF k='fumo' AND v NOT IN ('nao','fora','fumante') THEN RAISE EXCEPTION 'Fumo inválido'; END IF;
  IF k='pets' AND v NOT IN ('nao','tenho','convivo') THEN RAISE EXCEPTION 'Pets inválido'; END IF;
  IF k='social' AND v NOT IN ('silencioso','moderado','movimentada') THEN RAISE EXCEPTION 'Convivência inválida'; END IF;
 END LOOP;
 IF current_user IN ('authenticated','anon') THEN NEW.status_moradia:=OLD.status_moradia; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validar_ficha BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.validar_ficha_convivencia();

CREATE OR REPLACE FUNCTION public.validar_solicitante() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=NEW.solicitante_id AND tipo_conta='proprietario') THEN RAISE EXCEPTION 'Proprietários não enviam solicitações'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validar_solicitante BEFORE INSERT ON public.solicitacoes FOR EACH ROW EXECUTE FUNCTION public.validar_solicitante();

CREATE OR REPLACE FUNCTION public.janela_avaliacao(_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.moradias; c integer; abertura timestamptz; prazo timestamptz;
BEGIN
 SELECT * INTO m FROM public.moradias WHERE id=_id;
 IF NOT FOUND OR NOT public.pode_ver_moradia(_id,auth.uid()) THEN RETURN NULL; END IF;
 IF m.status='encerrada' THEN c:=0; prazo:=m.avaliacao_janela_fim; abertura:=prazo-interval '14 days';
 ELSE
  c:=floor(((extract(year FROM current_date)-extract(year FROM m.inicio))*12+extract(month FROM current_date)-extract(month FROM m.inicio))/3);
  IF c<1 THEN RETURN NULL; END IF;
  abertura:=m.inicio+(c*3)*interval '1 month';
  IF now()<abertura THEN c:=c-1; abertura:=m.inicio+(c*3)*interval '1 month'; END IF;
  IF c<1 THEN RETURN NULL; END IF;
  prazo:=abertura+interval '14 days';
 END IF;
 IF prazo IS NULL OR now()>=prazo THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('ciclo',c,'abertura',abertura,'fim',prazo,'peso',CASE WHEN c=0 THEN 2 ELSE 1 END);
END $$;
REVOKE ALL ON FUNCTION public.janela_avaliacao(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.janela_avaliacao(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.encerrar_moradia(_id uuid,_acao text,_motivo text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.moradias; u uuid:=auth.uid(); instante timestamptz:=now();
BEGIN
 SELECT * INTO m FROM public.moradias WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR u IS NULL OR (u<>m.proprietario_id AND u<>m.responsavel_id) THEN RAISE EXCEPTION 'Somente proprietário ou responsável podem encerrar'; END IF;
 IF _acao='pedir' THEN
  IF m.status<>'ativa' THEN RAISE EXCEPTION 'Moradia já está em encerramento'; END IF;
  UPDATE public.moradias SET status='encerramento_solicitado',encerramento_pedido_por=u,encerramento_pedido_em=instante,encerramento_previsto_em=instante+interval '15 days',encerramento_modalidade='aviso_previo',encerramento_motivo=NULL,contestacao=NULL WHERE id=_id;
 ELSIF _acao='acordo' THEN
  IF m.status<>'encerramento_solicitado' OR m.encerramento_pedido_por=u THEN RAISE EXCEPTION 'O outro lado precisa concordar'; END IF;
  UPDATE public.moradias SET status='encerrada',fim=current_date,avaliacao_janela_fim=instante+interval '14 days',encerramento_modalidade='acordo_mutuo' WHERE id=_id;
 ELSIF _acao='forcar' THEN
  IF m.status<>'encerramento_solicitado' OR m.encerramento_pedido_por<>u OR length(trim(_motivo))<5 OR length(_motivo)>600 THEN RAISE EXCEPTION 'Informe o motivo; somente quem iniciou pode registrar a saída unilateral'; END IF;
  UPDATE public.moradias SET status='encerrada',fim=current_date,avaliacao_janela_fim=instante+interval '14 days',encerramento_modalidade='unilateral',encerramento_motivo=trim(_motivo) WHERE id=_id;
 ELSIF _acao='contestar' THEN
  IF m.status<>'encerramento_solicitado' OR m.encerramento_pedido_por=u THEN RAISE EXCEPTION 'Não há pedido do outro lado'; END IF;
  UPDATE public.moradias SET contestacao='O outro lado não concordou com a saída imediata.' WHERE id=_id;
 ELSE RAISE EXCEPTION 'Ação inválida'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.encerrar_moradia(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.encerrar_moradia(uuid,text,text) TO authenticated,service_role;

UPDATE public.moradias SET encerramento_previsto_em=encerramento_pedido_em+interval '15 days',encerramento_modalidade='aviso_previo' WHERE status='encerramento_solicitado';
CREATE OR REPLACE FUNCTION public.processar_moradias() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r record;
BEGIN
 UPDATE public.moradias SET status='encerrada',fim=(encerramento_previsto_em AT TIME ZONE 'UTC')::date,avaliacao_janela_fim=encerramento_previsto_em+interval '14 days' WHERE status='encerramento_solicitado' AND encerramento_previsto_em<=now();
 UPDATE public.imoveis i SET ocupado=false WHERE i.ocupado AND NOT EXISTS(SELECT 1 FROM public.moradias m WHERE m.imovel_id=i.id AND m.status<>'encerrada');
 UPDATE public.profiles p SET status_moradia='procurando' WHERE p.status_moradia='morando' AND NOT EXISTS(SELECT 1 FROM public.moradia_moradores mm JOIN public.moradias m ON m.id=mm.moradia_id WHERE mm.morador_id=p.id AND m.status<>'encerrada');
 FOR r IN SELECT DISTINCT moradia_id FROM public.avaliacoes WHERE NOT revelada AND moradia_id IS NOT NULL LOOP PERFORM public.revelar_avaliacoes(r.moradia_id); END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.processar_moradias() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.processar_moradias() TO service_role;

CREATE OR REPLACE FUNCTION public.revelar_avaliacoes(_moradia_id uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 UPDATE public.avaliacoes a SET revelada=true WHERE a.moradia_id=_moradia_id AND NOT a.revelada AND (a.janela_fim<=now() OR EXISTS(SELECT 1 FROM public.avaliacoes b WHERE b.moradia_id=a.moradia_id AND b.ciclo=a.ciclo AND b.avaliador_id=a.avaliado_id AND b.avaliado_id=a.avaliador_id));
$$;
REVOKE ALL ON FUNCTION public.revelar_avaliacoes(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.revelar_avaliacoes(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.validar_avaliacao_ciclo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.moradias; c integer; abertura timestamptz; prazo timestamptz;
BEGIN
 SELECT * INTO m FROM public.moradias WHERE id=NEW.moradia_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Moradia obrigatória'; END IF;
 IF NEW.avaliador_id=NEW.avaliado_id OR NEW.imovel_id<>m.imovel_id THEN RAISE EXCEPTION 'Avaliação inválida'; END IF;
 IF NOT ((NEW.avaliador_id=m.proprietario_id AND EXISTS(SELECT 1 FROM public.moradia_moradores WHERE moradia_id=m.id AND morador_id=NEW.avaliado_id)) OR (NEW.avaliado_id=m.proprietario_id AND EXISTS(SELECT 1 FROM public.moradia_moradores WHERE moradia_id=m.id AND morador_id=NEW.avaliador_id))) THEN RAISE EXCEPTION 'Avalie somente o outro lado da moradia'; END IF;
 IF m.status='encerrada' THEN c:=0; prazo:=m.avaliacao_janela_fim;
 ELSE
  c:=floor(((extract(year FROM current_date)-extract(year FROM m.inicio))*12+extract(month FROM current_date)-extract(month FROM m.inicio))/3);
  abertura:=m.inicio+(c*3)*interval '1 month';
  IF now()<abertura THEN c:=c-1; abertura:=m.inicio+(c*3)*interval '1 month'; END IF;
  IF c<1 THEN RAISE EXCEPTION 'Primeira avaliação após três meses'; END IF;
  prazo:=abertura+interval '14 days';
 END IF;
 IF NEW.ciclo<>c OR prazo IS NULL OR now()>=prazo THEN RAISE EXCEPTION 'Ciclo fechado ou inválido'; END IF;
 NEW.peso:=CASE WHEN c=0 THEN 2 ELSE 1 END; NEW.janela_fim:=prazo; NEW.revelada:=false;
 RETURN NEW;
END $$;
CREATE TRIGGER validar_avaliacao_ciclo BEFORE INSERT ON public.avaliacoes FOR EACH ROW EXECUTE FUNCTION public.validar_avaliacao_ciclo();

CREATE OR REPLACE FUNCTION public.recalc_medias() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _imovel uuid:=COALESCE(NEW.imovel_id,OLD.imovel_id); _avaliado uuid:=COALESCE(NEW.avaliado_id,OLD.avaliado_id);
BEGIN
 UPDATE public.imoveis SET media_estrelas=COALESCE((SELECT round(sum(estrelas*peso)::numeric/nullif(sum(peso),0),1) FROM public.avaliacoes WHERE imovel_id=_imovel AND revelada),0) WHERE id=_imovel;
 UPDATE public.profiles SET media_estrelas=COALESCE((SELECT round(sum(estrelas*peso)::numeric/nullif(sum(peso),0),1) FROM public.avaliacoes WHERE avaliado_id=_avaliado AND revelada),0),total_avaliacoes=(SELECT count(*) FROM public.avaliacoes WHERE avaliado_id=_avaliado AND revelada) WHERE id=_avaliado;
 RETURN COALESCE(NEW,OLD);
END $$;

CREATE OR REPLACE FUNCTION public.sincronizar_classificacao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.profiles p SET status_moradia=CASE WHEN EXISTS(SELECT 1 FROM public.moradia_moradores mm JOIN public.moradias m ON m.id=mm.moradia_id WHERE mm.morador_id=p.id AND m.status<>'encerrada') THEN 'morando' ELSE 'procurando' END WHERE p.id IN (SELECT morador_id FROM public.moradia_moradores WHERE moradia_id=COALESCE(NEW.id,OLD.id));
 RETURN COALESCE(NEW,OLD);
END $$;
CREATE TRIGGER sincronizar_classificacao AFTER UPDATE OF status ON public.moradias FOR EACH ROW EXECUTE FUNCTION public.sincronizar_classificacao();

CREATE OR REPLACE FUNCTION public.resumo_convivencia_imovel(_imovel uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE total integer; resultado jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.chamados_moradores WHERE imovel_id=_imovel AND ativo AND aprovado) THEN RETURN '{}'::jsonb; END IF;
 SELECT count(DISTINCT p.id) INTO total FROM public.profiles p JOIN public.moradia_moradores mm ON mm.morador_id=p.id JOIN public.moradias m ON m.id=mm.moradia_id WHERE m.imovel_id=_imovel AND m.status='ativa' AND p.ficha_convivencia ? 'rotina';
 IF total<3 THEN RETURN '{}'::jsonb; END IF;
 SELECT COALESCE(jsonb_object_agg(key,valor),'{}'::jsonb) INTO resultado FROM (
  SELECT DISTINCT ON(e.key) e.key,e.value AS valor FROM public.profiles p JOIN public.moradia_moradores mm ON mm.morador_id=p.id JOIN public.moradias m ON m.id=mm.moradia_id CROSS JOIN LATERAL jsonb_each_text(p.ficha_convivencia) e WHERE m.imovel_id=_imovel AND m.status='ativa' AND e.key<>'bio' GROUP BY e.key,e.value ORDER BY e.key,count(DISTINCT p.id) DESC,e.value
 ) resumo;
 RETURN resultado;
END $$;
REVOKE ALL ON FUNCTION public.resumo_convivencia_imovel(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resumo_convivencia_imovel(uuid) TO anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';

REVOKE ALL ON FUNCTION public.validar_solicitante() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.validar_avaliacao_ciclo() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.sincronizar_classificacao() FROM PUBLIC,anon,authenticated;
ALTER FUNCTION public.janela_avaliacao(uuid) SECURITY INVOKER;
REVOKE ALL ON FUNCTION public.resumo_convivencia_imovel(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resumo_convivencia_imovel(uuid) TO service_role;
DROP FUNCTION public.encerrar_moradia(uuid,text,text);
CREATE FUNCTION public.encerrar_moradia(_id uuid,_acao text,_usuario uuid,_motivo text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m public.moradias; u uuid:=_usuario; instante timestamptz:=now();
BEGIN
 SELECT * INTO m FROM public.moradias WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR u IS NULL OR (u<>m.proprietario_id AND u<>m.responsavel_id) THEN RAISE EXCEPTION 'Somente proprietário ou responsável podem encerrar'; END IF;
 IF _acao='pedir' THEN
  IF m.status<>'ativa' THEN RAISE EXCEPTION 'Moradia já está em encerramento'; END IF;
  UPDATE public.moradias SET status='encerramento_solicitado',encerramento_pedido_por=u,encerramento_pedido_em=instante,encerramento_previsto_em=instante+interval '15 days',encerramento_modalidade='aviso_previo',encerramento_motivo=NULL,contestacao=NULL WHERE id=_id;
 ELSIF _acao='acordo' THEN
  IF m.status<>'encerramento_solicitado' OR m.encerramento_pedido_por=u THEN RAISE EXCEPTION 'O outro lado precisa concordar'; END IF;
  UPDATE public.moradias SET status='encerrada',fim=current_date,avaliacao_janela_fim=instante+interval '14 days',encerramento_modalidade='acordo_mutuo' WHERE id=_id;
 ELSIF _acao='forcar' THEN
  IF m.status<>'encerramento_solicitado' OR m.encerramento_pedido_por<>u OR length(trim(_motivo))<5 OR length(_motivo)>600 THEN RAISE EXCEPTION 'Informe o motivo; somente quem iniciou pode registrar a saída unilateral'; END IF;
  UPDATE public.moradias SET status='encerrada',fim=current_date,avaliacao_janela_fim=instante+interval '14 days',encerramento_modalidade='unilateral',encerramento_motivo=trim(_motivo) WHERE id=_id;
 ELSIF _acao='contestar' THEN
  IF m.status<>'encerramento_solicitado' OR m.encerramento_pedido_por=u THEN RAISE EXCEPTION 'Não há pedido do outro lado'; END IF;
  UPDATE public.moradias SET contestacao='O outro lado não concordou com a saída imediata.' WHERE id=_id;
 ELSE RAISE EXCEPTION 'Ação inválida'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.encerrar_moradia(uuid,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.encerrar_moradia(uuid,text,uuid,text) TO service_role;

CREATE POLICY "Proprietarios enviam fotos proprias" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='imoveis-fotos' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text AND EXISTS(SELECT 1 FROM public.profiles WHERE id=(SELECT auth.uid()) AND tipo_conta='proprietario'));
CREATE POLICY "Autor consulta fotos proprias" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='imoveis-fotos' AND owner_id=(SELECT auth.uid())::text AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE POLICY "Autor remove fotos proprias" ON storage.objects FOR DELETE TO authenticated USING(bucket_id='imoveis-fotos' AND owner_id=(SELECT auth.uid())::text AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE OR REPLACE FUNCTION public.validar_limite_fotos() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF cardinality(NEW.fotos)>5 THEN RAISE EXCEPTION 'Máximo de 5 fotos por anúncio'; END IF; RETURN NEW; END $$;
CREATE TRIGGER validar_limite_fotos BEFORE INSERT OR UPDATE OF fotos ON public.imoveis FOR EACH ROW EXECUTE FUNCTION public.validar_limite_fotos();

CREATE OR REPLACE FUNCTION public.resumo_convivencia_imovel(_imovel uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE resultado jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.chamados_moradores WHERE imovel_id=_imovel AND ativo AND aprovado) THEN RETURN '{}'::jsonb; END IF;
 WITH respostas AS (
 SELECT DISTINCT p.id,e.key,e.value FROM public.profiles p JOIN public.moradia_moradores mm ON mm.morador_id=p.id JOIN public.moradias m ON m.id=mm.moradia_id CROSS JOIN LATERAL jsonb_each_text(p.ficha_convivencia) e WHERE m.imovel_id=_imovel AND m.status='ativa' AND e.key<>'bio'
 ), elegiveis AS (SELECT key FROM respostas GROUP BY key HAVING count(DISTINCT id)>=3), predominantes AS (
 SELECT DISTINCT ON(r.key) r.key,r.value FROM respostas r JOIN elegiveis e USING(key) GROUP BY r.key,r.value ORDER BY r.key,count(DISTINCT r.id) DESC,r.value
 ) SELECT COALESCE(jsonb_object_agg(key,value),'{}'::jsonb) INTO resultado FROM predominantes;
 RETURN resultado;
END $$;
REVOKE ALL ON FUNCTION public.resumo_convivencia_imovel(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resumo_convivencia_imovel(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.sincronizar_classificacao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.profiles p SET status_moradia=CASE WHEN EXISTS(SELECT 1 FROM public.moradia_moradores mm JOIN public.moradias m ON m.id=mm.moradia_id WHERE mm.morador_id=p.id AND m.status<>'encerrada') THEN 'morando' ELSE 'procurando' END WHERE p.id IN (SELECT morador_id FROM public.moradia_moradores WHERE moradia_id=COALESCE(NEW.id,OLD.id));
 IF NEW.status='encerrada' THEN UPDATE public.chamados_moradores SET ativo=false WHERE moradia_id=NEW.id AND ativo; END IF;
 RETURN COALESCE(NEW,OLD);
END $$;
REVOKE ALL ON FUNCTION public.sincronizar_classificacao() FROM PUBLIC,anon,authenticated;