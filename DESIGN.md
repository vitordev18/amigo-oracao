# Design: Envelope lacrado

Painel do organizador. O e-mail (`src/template.js`) tem identidade própria e não segue este arquivo.

## Cores (`web/src/styles.scss`)
Fundo kraft `#c9a57b`, folha `#fffdf8`, lacre `#8f1020` (pressionado `#6d0b18`), tinta `#2a1f18`, secundária `#5c4a3e` (só sobre folha), ok `#1f5c36`.
Sobre o kraft, texto e links em tinta; erros ganham uma folha atrás.

## Tipo
`system-ui`. h1 1.75rem, h2 1.25rem, corpo 16px.

## Componentes
- Botão: altura mínima 2.75rem, raio 8px; primário em lacre, secundário com contorno. No celular ocupa a linha, exceto ao lado de um título.
- Folha (`.card`): raio 10px, sombra suave. Sem cartão dentro de cartão.
- Etapas (`.steps`): cinco colunas iguais; selo cheio = concluída, anel = atual.
- Envelope (`.next`): aba triangular e selo redondo, só para o próximo passo. É a única forma própria.
- Tabelas `.stack` viram blocos no celular.

## Não fazer
Confete, mascotes, clima de sorteio; decoração ou animação que atrase a tarefa; faixa lateral colorida.
