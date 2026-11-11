# Ferramentas: pagas da aula e alternativas gratuitas

Pesquisado em nov/2026. Preços e licenças mudam: confira a página oficial
antes de recomendar.

| Função | Na aula (pago) | Alternativa gratuita recomendada | Outras opções | Cuidados |
|---|---|---|---|---|
| Orquestração dos agentes | OpenBot | OpenBot (gratuito para uso pessoal) | — | Modelo testado: Claude Opus 5.5 |
| Voz dos personagens | ElevenLabs v3 via MCP (~900 a 1.000 créditos por vídeo) | **Chatterbox Multilingual** (Resemble AI, MIT, fine-tune `pt-br`, clona voz por amostra, roda local em Apple Silicon) | Kokoro-82M (Apache, leve e rápido, poucas vozes pt-BR); Edge TTS (vozes neurais pt-BR, grátis, não oficial) | O Chatterbox põe marca d'água inaudível (Perth). Só clone voz com direito de uso |
| Lip sync | ElevenLabs | **Rhubarb Lip Sync** (MIT) com `--recognizer phonetic` | — | Encaixa no 2D recortado: troca de SVG de boca por visema (A–H, X) |
| Legenda / tempos por palavra | — | **whisper.cpp** (`@remotion/install-whisper-cpp`) | faster-whisper, WhisperX | Use o texto do roteiro para corrigir a transcrição |
| Render | Remotion | **Remotion** | — | Gratuito para pessoa física e empresas de até 3 pessoas; acima disso, precisa de licença |
| Publicação | mLabs (uma assinatura por conta) | **Postiz self-hosted** (código aberto, Docker) | Navegador nativo do OpenBot (risco de detecção); Buffer free (limite de canais e fila) | No self-hosted, cada rede exige o seu próprio app de desenvolvedor |
| Imagens / personagens | — | SVG desenhado pelo próprio agente de Arte | Gerador de imagem que você já tiver | Assets salvos e reaproveitados economizam tokens |

## ElevenLabs, para comparar (fontes de terceiros, nov/2026)

Free 10 mil créditos/mês (sem uso comercial) · Starter ~US$ 6 (30 mil) ·
Creator ~US$ 22 (~121 mil) · Pro ~US$ 99 (~600 mil). No ritmo da aula
(~1 mil créditos por vídeo), o Starter rende cerca de 30 vídeos por mês, e 12
vídeos por dia pedem o Pro. Vale como teste de qualidade no piloto, se a voz
local não convencer.

## Dimensionamento

- Disco: no automático, os vídeos chegam rápido a 100 GB. Apague os brutos
  depois da aprovação e defina um limite na ficha.
- Mac de 16 GB: 1 render por vez e voz e render sem rodar em paralelo. Com 32
  GB ou mais, dá para 2 renders.
- Volume inicial com contas novas: de 3 a 6 vídeos por dia.
