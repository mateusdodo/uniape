CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _tipo_conta public.tipo_conta := CASE
    WHEN new.raw_user_meta_data ->> 'tipo_conta' = 'proprietario'
      THEN 'proprietario'::public.tipo_conta
    ELSE 'comum'::public.tipo_conta
  END;
  _tipo_usuario public.tipo_usuario := CASE
    WHEN _tipo_conta = 'proprietario'
      THEN 'proprietario'::public.tipo_usuario
    ELSE 'estudante'::public.tipo_usuario
  END;
BEGIN
  INSERT INTO public.profiles (
    id,
    nome,
    telefone,
    tipo,
    tipo_conta,
    proprietario_declarado_em
  )
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'telefone', ''), new.phone),
    _tipo_usuario,
    _tipo_conta,
    CASE WHEN _tipo_conta = 'proprietario' THEN now() ELSE NULL END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

UPDATE public.profiles
SET tipo = 'proprietario'::public.tipo_usuario,
    updated_at = now()
WHERE tipo_conta = 'proprietario'::public.tipo_conta
  AND tipo IS DISTINCT FROM 'proprietario'::public.tipo_usuario;