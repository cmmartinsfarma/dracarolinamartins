# QR do tutorial — floco de neve

QR para o papel de **7 × 4 cm** que vai colado atrás da boca do Quebra-Nozes. Leva ao
tutorial de uso do chaveiro NFC, que depois abre o presente.

## Destino

`https://dracarolinamartins.com.br/q/como-usar`

Página: `q/como-usar.html` (fora do gate de ativação; não pede cookie).

## Arquivos

| Arquivo | Uso |
| --- | --- |
| `qr-tutorial-floco-30mm.svg` | Versão recomendada, vetorial, 30 mm, fundo creme. |
| `qr-tutorial-floco-30mm-300dpi.png` | Prévia/impressão em 300 dpi (354 × 354 px). |
| `qr-tutorial-floco-30mm-transparente.svg` | Sem fundo, para papel creme. |
| `qr-tutorial-floco-30mm-transparente-300dpi.png` | Versão transparente em PNG. |
| `qr-tutorial-floco-30mm-sem-emblema.svg` | Sem o medalhão central. |
| `qr-tutorial-floco-30mm-sem-emblema-300dpi.png` | Idem, em PNG. |

## Especificação

- **Tamanho:** 30 mm (inclui a zona de silêncio de 4 módulos). No papel de 70 × 40 mm
  sobram 5 mm em cima e embaixo.
- **Módulos:** 33 × 33 (versão 4 do QR).
- **Correção de erro:** Q (25%).
- **Cores:** tinta `#1B2430` sobre creme `#FBF7EF`.
- **Zona de silêncio:** 4 módulos. Não colocar texto, logo ou arte dentro dela.

## Testes

Dois leitores independentes (jsQR e ZXing), todos lendo `https://dracarolinamartins.com.br/q/como-usar`:

| Amostra | jsQR | ZXing |
| --- | --- | --- |
| 30 mm · 300 dpi | ok | ok |
| 24 mm · 300 dpi | ok | ok |
| 24 mm · desfoque 0,35 · JPEG 88 | ok | ok |
| 26 mm · 150 dpi | ok | ok |
| 30 mm · JPEG 72 | ok | ok |
| 20 mm · 300 dpi | ok | ok |

A versão **transparente** já falhou no ZXing com desfoque/JPEG nas amostras menores —
use a versão com fundo creme ou imprima sobre papel claro.

## Impressão

- Imprimir a **30 mm**; abaixo de 24 mm a leitura fica dependente do aparelho.
- Papel matte, sem verniz/brilho em cima do QR.
- Manter a zona de silêncio limpa.
- Testar com 3 celulares reais (um iPhone e dois Android) antes de rodar a tiragem.

## Observação

O papel é pequeno: o QR funciona sozinho, mas se houver espaço, uma linha curta
("Aponte a câmera") ajuda quem não conhece o gesto. O tutorial completo fica na página.
