# TsendAudio

Aplicação Node.js que envia um áudio pelo WhatsApp usando [whatsapp-web.js](https://wwebjs.dev/) **como mensagem de voz (PTT)**, fazendo parecer que o próprio usuário gravou — **sem** marcador de "encaminhado".

## Como funciona

Para o áudio aparecer como uma "mensagem de voz" normal (igual ao microfone do app), e **não** como um arquivo de áudio anexado nem como "Encaminhado", duas regras precisam ser respeitadas:

1. Enviar com a opção `sendAudioAsVoice: true`. Isso transforma a mídia em PTT (push-to-talk), exibindo a forma de onda azul/verde típica do WhatsApp.
2. **Nunca** definir `isForwarded: true` no envio. Esse é o único motivo pelo qual o WhatsApp mostra o rótulo "Encaminhada".

Além disso, o arquivo deve idealmente estar em **OGG/Opus mono 48kHz**, que é exatamente o formato gerado pelo gravador nativo do WhatsApp. Outros formatos (mp3, m4a, wav) funcionam, mas podem ficar com qualidade pior ou demorar mais para tocar.

### Conversão recomendada (ffmpeg)

```powershell
ffmpeg -i entrada.mp3 -c:a libopus -b:a 32k -vbr on -compression_level 10 -ac 1 -ar 48000 audio.ogg
```

## Instalação

```powershell
npm install
```

## Configuração

Edite [index.js](index.js):

- `DESTINATARIO`: número no formato `55DDDNUMERO@c.us` (Brasil = país 55).
- `AUDIO_PATH`: caminho do arquivo (padrão: `audio.ogg` na raiz do projeto).

## Execução

```powershell
npm start
```

Na primeira execução um QR Code aparece no terminal — escaneie em:
**WhatsApp do celular → Configurações → Aparelhos conectados → Conectar um aparelho**.

A sessão é salva em `.wwebjs_auth/` (via `LocalAuth`), então execuções seguintes **não** pedem QR de novo.

## Observações importantes

- Use uma conta própria ou autorizada. Envio em massa / não solicitado pode levar a banimento da conta no WhatsApp.
- A biblioteca `whatsapp-web.js` é não-oficial; mudanças no WhatsApp Web podem quebrá-la — mantenha atualizada (`npm update whatsapp-web.js`).
- Para enviar para grupo, use o ID `xxxxxxxxxx@g.us` no lugar de `@c.us`.
