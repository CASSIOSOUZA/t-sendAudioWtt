/**
 * @file index.js
 * @description
 * Aplicação Node.js que envia um arquivo de áudio pelo WhatsApp como
 * MENSAGEM DE VOZ (PTT - Push To Talk), aparentando ter sido gravada pelo
 * próprio usuário no microfone do app — sem rótulo de "Encaminhada" e
 * sem aparecer como anexo de arquivo de áudio.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 *  REGRAS PARA O ÁUDIO PARECER UMA GRAVAÇÃO REAL DO USUÁRIO
 * ─────────────────────────────────────────────────────────────────────────────
 *  1. Enviar com a opção { sendAudioAsVoice: true }.
 *     → Faz o WhatsApp renderizar como PTT (forma de onda azul/verde).
 *  2. NUNCA passar { isForwarded: true }.
 *     → Esse é o único parâmetro que adiciona o rótulo "Encaminhada".
 *  3. Converter o áudio para OGG / Opus mono 48kHz antes de enviar.
 *     → É exatamente o formato gerado pelo gravador nativo do WhatsApp.
 *     → Sem isso, o destinatário pode ver:
 *       "O áudio não está disponível porque há algo errado com o arquivo".
 *
 * ─────────────────────────────────────────────────────────────────────────────
 *  DEPENDÊNCIAS
 * ─────────────────────────────────────────────────────────────────────────────
 *  - whatsapp-web.js  → cliente não-oficial do WhatsApp Web via Puppeteer.
 *  - qrcode-terminal  → renderiza o QR Code de pareamento no console.
 *  - ffmpeg-static    → fornece um binário do ffmpeg embutido (sem instalar
 *                       nada no SO) usado para converter o áudio em OGG/Opus.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 *  FLUXO DE EXECUÇÃO
 * ─────────────────────────────────────────────────────────────────────────────
 *   1. Cliente é inicializado com sessão persistente (LocalAuth).
 *   2. Na primeira execução, exibe QR Code para parear com o celular
 *      (WhatsApp → Aparelhos conectados → Conectar um aparelho).
 *   3. Quando o evento `ready` dispara:
 *        a) Aguarda alguns segundos para a sessão sincronizar
 *           (evita o erro "No LID for user" do novo sistema do WhatsApp).
 *        b) Resolve o JID real do número via `getNumberId`.
 *        c) Converte o arquivo de áudio para OGG/Opus mono 48kHz.
 *        d) Envia como PTT.
 *   4. Encerra a sessão e o processo.
 */

const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

// =================== CONFIGURE AQUI ===================
/**
 * Número de destino no formato internacional, somente dígitos.
 * Exemplo Brasil: 55 (país) + 62 (DDD) + 985617684 (número).
 * @type {string}
 */
const NUMERO = '5562985617684';

/**
 * Caminho absoluto do arquivo de áudio que será enviado.
 * Aceita qualquer formato suportado pelo ffmpeg (mp3, m4a, wav, ogg, etc.).
 * @type {string}
 */
const AUDIO_PATH = path.join(__dirname, 'SublimeRoupas.m4a');
// ======================================================

/**
 * Converte um arquivo de áudio qualquer para OGG/Opus mono 48kHz —
 * formato nativo de mensagem de voz (PTT) do WhatsApp.
 *
 * Parâmetros do ffmpeg utilizados:
 *  - `-vn`                  : descarta qualquer trilha de vídeo.
 *  - `-c:a libopus`         : codec Opus (mesmo do WhatsApp).
 *  - `-b:a 32k`             : bitrate baixo otimizado para voz.
 *  - `-vbr on`              : variable bitrate ligado (qualidade adaptativa).
 *  - `-compression_level 10`: máxima compressão (sem perda perceptível em voz).
 *  - `-ac 1`                : 1 canal (mono).
 *  - `-ar 48000`            : 48 kHz, taxa nativa do Opus no WhatsApp.
 *
 * @param {string} entrada Caminho do arquivo original.
 * @returns {string} Caminho do arquivo `.ptt.ogg` gerado.
 * @throws {Error} Se o ffmpeg retornar código de saída diferente de 0.
 */
function converterParaOpus(entrada) {
    const saida = path.join(
        path.dirname(entrada),
        path.basename(entrada, path.extname(entrada)) + '.ptt.ogg'
    );

    const args = [
        '-y',                       // sobrescreve saída sem perguntar
        '-i', entrada,              // arquivo de entrada
        '-vn',                      // ignora vídeo
        '-c:a', 'libopus',          // codec de áudio Opus
        '-b:a', '32k',              // bitrate alvo (voz)
        '-vbr', 'on',               // VBR ligado
        '-compression_level', '10', // compressão máxima
        '-ac', '1',                 // mono
        '-ar', '48000',             // 48 kHz
        saida
    ];

    console.log('Convertendo áudio para OGG/Opus...');
    const result = spawnSync(ffmpegPath, args, { stdio: 'inherit' });
    if (result.status !== 0) {
        throw new Error('Falha ao converter áudio com ffmpeg.');
    }
    return saida;
}

/**
 * Instância do cliente WhatsApp Web.
 *
 * - `LocalAuth({ clientId: 'tsendaudio' })` salva a sessão em disco
 *   (`.wwebjs_auth/session-tsendaudio/`), evitando novo QR a cada execução.
 * - `headless: true` roda o Chromium sem janela.
 * - As flags `--no-sandbox` aumentam compatibilidade em Windows/CI.
 */
const client = new Client({
    authStrategy: new LocalAuth({ clientId: 'tsendaudio' }),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

/**
 * Evento disparado quando o WhatsApp Web pede pareamento.
 * Renderiza o QR Code no terminal para escanear com o celular em:
 * WhatsApp → Aparelhos conectados → Conectar um aparelho.
 */
client.on('qr', (qr) => {
    console.log('Escaneie o QR Code abaixo com o WhatsApp do celular:');
    qrcode.generate(qr, { small: true });
});

/** Disparado quando as credenciais foram aceitas e salvas. */
client.on('authenticated', () => {
    console.log('Autenticado com sucesso.');
});

/** Disparado se a autenticação falhar (sessão inválida/expirada). */
client.on('auth_failure', (msg) => {
    console.error('Falha na autenticação:', msg);
});

/**
 * Evento principal: cliente totalmente carregado e pronto para enviar.
 * Aqui executamos a sequência completa: aguardar sync → resolver número →
 * converter áudio → enviar como PTT → encerrar.
 */
client.on('ready', async () => {
    console.log('Cliente pronto. Preparando envio de áudio...');

    try {
        if (!fs.existsSync(AUDIO_PATH)) {
            throw new Error(`Arquivo de áudio não encontrado em: ${AUDIO_PATH}`);
        }

        // Aguarda WhatsApp Web sincronizar (evita "No LID for user")
        console.log('Aguardando sincronização da sessão...');
        await new Promise((r) => setTimeout(r, 8000));

        // Resolve o ID real do número (lida com o novo sistema LID)
        const numberId = await client.getNumberId(NUMERO);
        if (!numberId) {
            throw new Error(`O número ${NUMERO} não está registrado no WhatsApp.`);
        }
        const destinatario = numberId._serialized;
        console.log('Destinatário resolvido:', destinatario);

        // Converte para OGG/Opus (formato esperado de PTT)
        const audioOgg = converterParaOpus(AUDIO_PATH);

        // Carrega o arquivo convertido como MessageMedia
        const media = MessageMedia.fromFilePath(audioOgg);

        // Envio como PTT (mensagem de voz). NÃO setamos isForwarded.
        await client.sendMessage(destinatario, media, {
            sendAudioAsVoice: true
        });

        console.log('Áudio enviado como mensagem de voz (PTT) com sucesso.');
    } catch (err) {
        console.error('Erro ao enviar áudio:', err);
    } finally {
        // Mantém o processo vivo um instante para garantir flush da mensagem
        setTimeout(() => client.destroy().then(() => process.exit(0)), 5000);
    }
});

// Inicializa o cliente (abre o Chromium e conecta ao WhatsApp Web).
client.initialize();
