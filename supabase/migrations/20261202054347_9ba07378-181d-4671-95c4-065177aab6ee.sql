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