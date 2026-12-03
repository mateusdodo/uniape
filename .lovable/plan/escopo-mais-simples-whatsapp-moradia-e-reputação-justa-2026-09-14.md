# Escopo mais simples: WhatsApp, moradia e reputação justa

O app passa a fazer uma coisa bem feita: apresentar imóveis, receber solicitações (sozinho ou em grupo) e, no aceite, entregar o contato num grupo de WhatsApp. Negociação e aluguel acontecem fora do app. O que fica aqui é a reputação.

## 1. Anúncio: quartos como sugestão, não como limite

- "Vagas disponíveis" sai do formulário. Entra "Quantos quartos a casa tem" como informação sugerida.
- O dono escolhe se o anúncio está **aberto** ou **fechado** para novas solicitações — é ele quem controla, não um contador.
- Nova opção no cadastro: **"Permitir que os moradores procurem novas pessoas"**. Ligada, quem mora na casa pode publicar um chamado "procuramos mais alguém" e reabrir a busca; desligada, só o dono.
- Nos cartões e na página do imóvel, o texto passa a ser "3 quartos — sugestão de 3 pessoas, combinável" em vez de "2 vagas livres".

## 2. Papéis claros: conta comum e conta de proprietário

Seguindo o fluxograma:

- Criar conta → confirmar e-mail → escolher **conta comum** ou **conta de proprietário**.
- Conta comum: procura imóveis, cria grupos, envia solicitações.
- Conta de proprietário: cadastra imóveis. Por enquanto é uma **declaração simples** (a pessoa informa os dados e declara ser responsável pelo imóvel); o campo de documento fica preparado para verificação futura, com selo "verificado" desligado. Esse selo de verificação, por obvio, é mais bem quisto na busca dos usuarios, para saber se o proprietario é confiavel por ser verificado, o que estimula com que os propriétarios busquem fazer essa verificação
- Enquanto o e-mail não é confirmado, a pessoa vê um aviso "conta ainda não validada" e não consegue anunciar nem solicitar.
- Moradores autorizados de uma casa também podem publicar o chamado por novas pessoas — sem virar proprietários.

## 3. Aceite → grupo de WhatsApp

- Ao aceitar uma solicitação, o dono informa (ou cola) o **link do grupo de WhatsApp**. Se não tiver, o app mostra as instruções e os telefones do grupo para ele criar em segundos. Ou se o propriétario nao desejar ou nao quer ter o trabalho de criar um grupo, ele so informa o numero dele. Entao na aba de solicitações, quando ele aprova uma solicitação,  ja aparece um botao de "Entrar em Contato" (tanto para o proprietário quanto para o inquilino) 
- O solicitante e os integrantes do grupo passam a ver o botão "Entrar no grupo do WhatsApp" na tela de solicitações.
- A "Conversa da casa" dentro do app sai — o WhatsApp assume esse papel.
- O aceite registra uma **moradia** (quem mora, em qual imóvel, desde quando). É esse registro que sustenta as estrelas.

## 4. Contratos e pagamentos saem do app

A página de contratos e todo o controle de mensalidades são removidos. No lugar entra **Minha moradia**: onde moro / quem mora nos meus imóveis, com a ação de encerrar a moradia.

## 5. Avaliação justa: saída confirmada pelos dois lados

Regra central contra abuso:

- Qualquer um dos dois lados pode **pedir o encerramento** da moradia. Ela só encerra de fato quando **o outro lado confirma**, ou automaticamente **após 7 dias** sem resposta.
- Enquanto a moradia está ativa, o imóvel não pode ser anunciado como livre por baixo dos panos: o anúncio mostra "ocupado" e os moradores veem esse estado — se o dono reabrir indevidamente, os moradores enxergam e podem contestar.
- A avaliação **só abre depois do encerramento**, com janela de 14 dias, e é **mútua e às cegas**: cada nota fica oculta até os dois avaliarem ou a janela fechar.
- Quem não avaliar não vê a nota recebida naquele ciclo, mas a nota do outro vale — isso remove o incentivo de retaliar.
- Uma avaliação por pessoa por moradia, sem edição depois de revelada, e a média do perfil só passa a exibir número depois de 2 avaliações (antes disso, "novo").
- O dono avalia cada morador individualmente (ou o grupo de uma vez, com a mesma nota); cada morador avalia o dono.

## Detalhes técnicos

Banco (migração):

- `imoveis`: remover dependência de `vagas_disponiveis` na lógica; adicionar `quartos`, `aceita_solicitacoes boolean`, `moradores_podem_recrutar boolean`, `whatsapp_grupo_url text`.
- Nova `moradias` (imovel_id, grupo_id, responsavel_id, inicio, fim, status ativo/encerramento_solicitado/encerrada, encerramento_pedido_por, encerramento_pedido_em) + `moradia_moradores`.
- Nova `chamados_moradores` (post de morador procurando gente), com policy que exige `moradores_podem_recrutar` e vínculo de moradia ativa.
- `avaliacoes`: trocar `contrato_id` por `moradia_id`, adicionar `revelada boolean` e `janela_fim`; média do perfil recalculada só sobre avaliações reveladas.
- `profiles`: `tipo_conta` (comum/proprietario), `proprietario_declarado_em`, `verificado boolean default false`.
- Remover `contratos`, `pagamentos` e `mensagens_contrato` (destrutivo — pedirá confirmação).
- GRANTs + RLS em todas as tabelas novas; encerramento e revelação de avaliações via função server com checagem dos dois lados.

App:

- `painel.functions.ts`: trocar contratos/pagamentos por `listMinhaMoradia`, `pedirEncerramento`, `confirmarEncerramento`, `avaliarMoradia`; `responderSolicitacao` passa a criar moradia + guardar link do WhatsApp.
- Rotas: remover `_authenticated/contratos.tsx` e `_authenticated/conversas.tsx`; criar `_authenticated/moradia.tsx` e `_authenticated/avaliacoes.tsx`.
- `auth.tsx`: passo de escolha de tipo de conta; `anunciar.tsx`: quartos, toggles e link do WhatsApp.
- Job simples (verificação em leitura) aplica o prazo de 7 dias e a revelação após 14 dias, sem cron.