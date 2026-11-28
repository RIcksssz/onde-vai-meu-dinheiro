# Onde vai meu dinheiro

Anote ganhos e gastos, acompanhe seu saldo e veja, por categoria, para onde vai o seu dinheiro.

**Abrir o aplicativo:** https://ricksssz.github.io/onde-vai-meu-dinheiro/

## Instalar no celular

Abra o endereço publicado no celular e adicione à tela inicial:

- **Android (Chrome):** menu de três pontos, depois **Instalar app** ou **Adicionar à tela inicial**.
- **iPhone (Safari):** botão **Compartilhar**, depois **Adicionar à Tela de Início**.

Depois da primeira visita o aplicativo também abre sem internet. Use sempre o ícone
instalado: no iPhone ele guarda os dados separados do Safari.

## Como usar

1. Abra o arquivo `index.html` no navegador (ou o endereço publicado no GitHub Pages).
2. Em **Saldo hoje**, informe quanto você tem. Pode ser zero ou negativo.
3. No formulário, escolha **Gasto** ou **Ganho**, preencha valor e data e clique em adicionar.
4. Clique em uma barra em **Para onde foi** para ver só os gastos daquela categoria.
5. Use as setas no topo para trocar de mês.

## Saldo

O saldo considera todos os ganhos e gastos com data até hoje. Lançamentos com data futura
entram quando o dia chegar. Se você anotar um gasto antigo que já estava descontado do
valor informado, use **Ajustar saldo**.

## Sugestão de categoria

Ao escrever uma descrição com uma palavra conhecida (por exemplo `ifood`, `pizza` ou
`uber`), o aplicativo pergunta se deve usar a categoria correspondente.

- **Sim**: salva a escolha. Da próxima vez a categoria é selecionada sozinha.
- **Não**: não pergunta mais sobre essa palavra.

Enquanto a pergunta estiver aberta, o gasto não é salvo: responda ou escolha a categoria.

Em **Palavras salvas** você pode fazer o aplicativo esquecer uma resposta.
Se você escolher a categoria manualmente, ela não é trocada.

## Onde ficam os dados

Tudo fica salvo apenas no navegador que você usou (`localStorage`).
Nada é enviado para o GitHub ou para qualquer servidor.

- Outro computador ou navegador começa vazio.
- Limpar os dados do navegador apaga tudo.
- A versão aberta do arquivo e a versão publicada guardam dados separados.

Use **Baixar backup** de vez em quando. O arquivo inclui lançamentos, saldo e palavras
salvas. Para recuperar ou levar os dados para outro lugar, use **Restaurar backup**.

## Desenvolvimento

Não há dependências nem etapa de build.

```
node --test
```
