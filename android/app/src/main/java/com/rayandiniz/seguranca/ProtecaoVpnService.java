package com.rayandiniz.seguranca;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.VpnService;
import android.os.ParcelFileDescriptor;
import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Proteção de links: uma VPN que fica só dentro do aparelho.
 *
 * Ela não manda o tráfego para servidor nenhum. A única coisa que passa por ela são as perguntas de DNS
 * ("qual o endereço de tal site?"): o Android usa o endereço falso 10.111.222.2 como DNS, e só esse endereço
 * entra no túnel. Para cada pergunta, o nome do site é comparado com a lista da URLhaus (web/dados/lista-links.js).
 *  - Se está na lista: responde "esse site não existe" (NXDOMAIN) e o site não abre, em qualquer app.
 *  - Se não está: repassa a pergunta para o DNS da rede atual, por um socket protegido (fora do túnel).
 * Nenhuma navegação é guardada; só os últimos sites bloqueados, para mostrar no painel.
 *
 * Limites: bloqueia o site inteiro (o nome), não um link específico; não pega endereços que são só números (IP);
 * apps ou navegadores com DNS próprio criptografado (DNS privado em modo estrito, DoH) passam por fora.
 */
public class ProtecaoVpnService extends VpnService {

    public static final String PARAR = "com.rayandiniz.seguranca.PARAR_PROTECAO";
    static final String PREFS = "protecao";
    private static final String ENDERECO = "10.111.222.1";
    private static final String DNS_FALSO = "10.111.222.2";
    private static final String[] DNS_RESERVA = { "1.1.1.1", "8.8.8.8" };

    private static volatile boolean ligada = false;
    private ParcelFileDescriptor tunel;
    private Thread leitor;
    private ExecutorService repasse;
    private FileOutputStream saida;
    private Set<String> bloqueados = new HashSet<>();
    private volatile List<InetAddress> dnsDaRede = new ArrayList<>();
    private int contagem;

    static boolean estaLigada() { return ligada; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && PARAR.equals(intent.getAction())) {
            parar();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (tunel == null) iniciar();
        return START_STICKY;
    }

    private void iniciar() {
        bloqueados = carregarLista(this);
        dnsDaRede = dnsDaRedeAtual();
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        contagem = p.getInt("bloqueados", 0);
        try {
            Builder b = new Builder()
                .setSession("Segurança: proteção de links")
                .addAddress(ENDERECO, 32)
                .addDnsServer(DNS_FALSO)
                .addRoute(DNS_FALSO, 32) // só o DNS falso entra no túnel; o resto da internet segue normal
                .setBlocking(true);
            tunel = b.establish();
        } catch (Exception e) {
            tunel = null;
        }
        if (tunel == null) {
            stopSelf();
            return;
        }
        ligada = true;
        p.edit().putBoolean("ligada", true).apply();
        saida = new FileOutputStream(tunel.getFileDescriptor());
        repasse = Executors.newFixedThreadPool(4);
        leitor = new Thread(this::ler, "protecao-dns");
        leitor.start();
    }

    private void ler() {
        byte[] buf = new byte[32767];
        try (FileInputStream entrada = new FileInputStream(tunel.getFileDescriptor())) {
            while (!Thread.currentThread().isInterrupted()) {
                int n = entrada.read(buf);
                if (n <= 0) continue;
                byte[] pacote = new byte[n];
                System.arraycopy(buf, 0, pacote, 0, n);
                tratar(pacote);
            }
        } catch (Exception e) {
            // Túnel fechado: a proteção foi desligada.
        }
    }

    // Só trata IPv4 + UDP para a porta 53 do DNS falso.
    private void tratar(byte[] p) {
        if (p.length < 28 || (p[0] >> 4) != 4) return;
        int ihl = (p[0] & 0x0f) * 4;
        if (p[9] != 17 || p.length < ihl + 8) return;
        int portaDestino = ((p[ihl + 2] & 0xff) << 8) | (p[ihl + 3] & 0xff);
        if (portaDestino != 53) return;
        int tamanhoUdp = ((p[ihl + 4] & 0xff) << 8) | (p[ihl + 5] & 0xff);
        int ini = ihl + 8;
        int fim = Math.min(p.length, ihl + tamanhoUdp);
        if (fim - ini < 12) return;
        byte[] dns = new byte[fim - ini];
        System.arraycopy(p, ini, dns, 0, dns.length);
        String nome = nomePerguntado(dns);
        if (nome != null && bloqueado(nome)) {
            responder(p, ihl, nxdomain(dns));
            registrar(nome);
            return;
        }
        repasse.execute(() -> {
            byte[] resposta = perguntar(dns);
            if (resposta != null) responder(p, ihl, resposta);
        });
    }

    private boolean bloqueado(String nome) {
        String n = nome.toLowerCase(Locale.ROOT);
        if (n.endsWith(".")) n = n.substring(0, n.length() - 1);
        if (bloqueados.contains(n)) return true;
        return n.startsWith("www.") && bloqueados.contains(n.substring(4));
    }

    static String nomePerguntado(byte[] dns) {
        int qd = ((dns[4] & 0xff) << 8) | (dns[5] & 0xff);
        if (qd < 1) return null;
        StringBuilder sb = new StringBuilder();
        int i = 12;
        while (i < dns.length) {
            int len = dns[i] & 0xff;
            if (len == 0) break;
            if (len > 63 || i + 1 + len > dns.length) return null;
            if (sb.length() > 0) sb.append('.');
            sb.append(new String(dns, i + 1, len, StandardCharsets.US_ASCII));
            i += 1 + len;
        }
        return sb.length() > 0 ? sb.toString() : null;
    }

    // Resposta "esse nome não existe", com a mesma pergunta.
    private static byte[] nxdomain(byte[] q) {
        byte[] r = q.clone();
        r[2] = (byte) (0x80 | (q[2] & 0x79)); // QR=1, mantém opcode e RD
        r[3] = (byte) 0x83; // RA=1, RCODE=3 (NXDOMAIN)
        r[6] = 0; r[7] = 0; // respostas
        r[8] = 0; r[9] = 0; // autoridade
        r[10] = 0; r[11] = 0; // adicionais
        // Corta tudo depois da pergunta (registros adicionais, como EDNS).
        int i = 12;
        while (i < r.length && (r[i] & 0xff) != 0) i += 1 + (r[i] & 0xff);
        int fim = Math.min(r.length, i + 5);
        byte[] cortado = new byte[fim];
        System.arraycopy(r, 0, cortado, 0, fim);
        return cortado;
    }

    private byte[] perguntar(byte[] dns) {
        List<InetAddress> servidores = new ArrayList<>(dnsDaRede);
        if (servidores.isEmpty()) {
            dnsDaRede = dnsDaRedeAtual();
            servidores.addAll(dnsDaRede);
        }
        for (String r : DNS_RESERVA) {
            try { servidores.add(InetAddress.getByName(r)); } catch (Exception ignorado) { }
        }
        for (InetAddress servidor : servidores) {
            try (DatagramSocket s = new DatagramSocket()) {
                protect(s); // este socket sai pela rede normal, não pelo túnel
                s.setSoTimeout(4000);
                s.send(new DatagramPacket(dns, dns.length, servidor, 53));
                byte[] buf = new byte[4096];
                DatagramPacket resp = new DatagramPacket(buf, buf.length);
                s.receive(resp);
                byte[] r = new byte[resp.getLength()];
                System.arraycopy(buf, 0, r, 0, r.length);
                return r;
            } catch (Exception e) {
                // tenta o próximo servidor
            }
        }
        return null;
    }

    // Monta o pacote IPv4 + UDP de volta, com origem e destino trocados.
    private void responder(byte[] pedido, int ihl, byte[] dns) {
        int total = 20 + 8 + dns.length;
        byte[] r = new byte[total];
        r[0] = 0x45;
        r[2] = (byte) (total >> 8); r[3] = (byte) total;
        r[6] = 0x40; // não fragmentar
        r[8] = 64; // TTL
        r[9] = 17; // UDP
        System.arraycopy(pedido, 16, r, 12, 4); // origem = destino do pedido
        System.arraycopy(pedido, 12, r, 16, 4); // destino = origem do pedido
        int soma = somaVerificacao(r, 0, 20);
        r[10] = (byte) (soma >> 8); r[11] = (byte) soma;
        r[20] = pedido[ihl + 2]; r[21] = pedido[ihl + 3]; // porta de origem = 53
        r[22] = pedido[ihl]; r[23] = pedido[ihl + 1];     // porta de destino = a do app
        int udp = 8 + dns.length;
        r[24] = (byte) (udp >> 8); r[25] = (byte) udp;
        // Soma do UDP em zero: permitido no IPv4.
        System.arraycopy(dns, 0, r, 28, dns.length);
        synchronized (this) {
            try {
                if (saida != null) saida.write(r);
            } catch (Exception ignorado) {
                // túnel fechando
            }
        }
    }

    private static int somaVerificacao(byte[] b, int ini, int len) {
        long soma = 0;
        for (int i = ini; i < ini + len; i += 2) soma += ((b[i] & 0xff) << 8) | (i + 1 < ini + len ? (b[i + 1] & 0xff) : 0);
        while ((soma >> 16) != 0) soma = (soma & 0xffff) + (soma >> 16);
        return (int) (~soma & 0xffff);
    }

    // Guarda a contagem e os últimos 20 sites bloqueados (sem mais nada da navegação).
    private synchronized void registrar(String nome) {
        contagem++;
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        try {
            JSONArray antigos = new JSONArray(p.getString("recentes", "[]"));
            JSONArray novos = new JSONArray();
            novos.put(new JSONObject().put("site", nome).put("em", System.currentTimeMillis()));
            for (int i = 0; i < antigos.length() && novos.length() < 20; i++) {
                if (!nome.equals(antigos.getJSONObject(i).optString("site"))) novos.put(antigos.getJSONObject(i));
            }
            p.edit().putInt("bloqueados", contagem).putString("recentes", novos.toString()).apply();
        } catch (Exception ignorado) { }
    }

    private List<InetAddress> dnsDaRedeAtual() {
        List<InetAddress> lista = new ArrayList<>();
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities c = cm.getNetworkCapabilities(n);
                if (c == null || c.hasTransport(NetworkCapabilities.TRANSPORT_VPN) || !c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) continue;
                LinkProperties lp = cm.getLinkProperties(n);
                if (lp == null) continue;
                for (InetAddress a : lp.getDnsServers()) if (a instanceof Inet4Address && !lista.contains(a)) lista.add(a);
            }
        } catch (Exception ignorado) { }
        return lista;
    }

    // Lê os nomes da lista que vai junto com o app (a mesma que a página usa).
    static Set<String> carregarLista(Context ctx) {
        Set<String> s = new HashSet<>();
        try (InputStream in = ctx.getAssets().open("public/dados/lista-links.js")) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            String texto = bos.toString("UTF-8");
            int ini = texto.indexOf('{', texto.indexOf("SegDadosListaLinks"));
            int fim = texto.lastIndexOf('}');
            JSONObject dados = new JSONObject(texto.substring(ini, fim + 1));
            for (String h : dados.optString("hosts", "").split("\n")) {
                if (!h.isEmpty()) s.add(h);
            }
        } catch (Exception ignorado) { }
        return s;
    }

    private void parar() {
        ligada = false;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("ligada", false).apply();
        if (leitor != null) leitor.interrupt();
        if (repasse != null) repasse.shutdownNow();
        try { if (tunel != null) tunel.close(); } catch (Exception ignorado) { }
        tunel = null;
        synchronized (this) { saida = null; }
    }

    @Override
    public void onRevoke() {
        // Outra VPN foi ligada ou a pessoa desligou nos ajustes.
        parar();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        parar();
        super.onDestroy();
    }
}
