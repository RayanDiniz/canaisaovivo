package com.rayandiniz.seguranca;

import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.VpnService;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.app.AppOpsManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.provider.Telephony;
import android.telecom.TelecomManager;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Olha o aparelho para a Segurança. Só lê: nunca muda ajustes nem mexe em outros apps.
 *
 * O que o Android deixa ver sem root:
 *  - apps com ícone na tela inicial (pela declaração &lt;queries&gt; do manifesto, sem QUERY_ALL_PACKAGES);
 *  - as permissões pedidas e concedidas de cada um, quem instalou, versão e datas;
 *  - quem está com acessibilidade, administrador do aparelho ou leitura de notificações ligados;
 *  - o arquivo APK de cada app, só para calcular o código SHA-256;
 *  - ajustes do sistema: bloqueio de tela, atualização de segurança, opções do desenvolvedor e depuração USB.
 * O que não dá para ver: o que os apps fazem por dentro, os dados deles e o que rodam em segundo plano.
 */
@CapacitorPlugin(name = "Seguranca")
public class SegurancaPlugin extends Plugin {

    private static final Pattern PACOTE = Pattern.compile("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$");
    private static final Pattern LINK_VT = Pattern.compile("^https://www\\.virustotal\\.com/gui/file/[a-f0-9]{64}$");

    @PluginMethod
    public void listarApps(PluginCall call) {
        final boolean comSistema = Boolean.TRUE.equals(call.getBoolean("sistema", false));
        getBridge().execute(() -> {
            try {
                call.resolve(new JSObject().put("apps", ler(comSistema)));
            } catch (Exception e) {
                call.reject("Não consegui ler a lista de apps.");
            }
        });
    }

    private JSArray ler(boolean comSistema) {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        Set<String> acessibilidade = pacotesDoAjuste(Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES));
        Set<String> notificacoes = pacotesDoAjuste(Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners"));
        Set<String> administradores = new HashSet<>();
        DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
        if (dpm != null && dpm.getActiveAdmins() != null) {
            for (ComponentName c : dpm.getActiveAdmins()) administradores.add(c.getPackageName());
        }
        String smsPadrao = Telephony.Sms.getDefaultSmsPackage(ctx);
        String discadorPadrao = null;
        TelecomManager tm = (TelecomManager) ctx.getSystemService(Context.TELECOM_SERVICE);
        if (tm != null) discadorPadrao = tm.getDefaultDialerPackage();
        AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);

        JSArray lista = new JSArray();
        List<PackageInfo> pacotes = pm.getInstalledPackages(PackageManager.GET_PERMISSIONS);
        for (PackageInfo p : pacotes) {
            ApplicationInfo ai = p.applicationInfo;
            if (ai == null) continue;
            boolean sistema = (ai.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0;
            if (sistema && !comSistema) continue;
            // Só apps que a pessoa enxerga: com ícone na tela inicial.
            if (pm.getLaunchIntentForPackage(p.packageName) == null && !acessibilidade.contains(p.packageName)
                && !administradores.contains(p.packageName) && !notificacoes.contains(p.packageName) && !comSistema) continue;

            JSObject app = new JSObject();
            app.put("pacote", p.packageName);
            app.put("nome", String.valueOf(pm.getApplicationLabel(ai)));
            app.put("versao", p.versionName);
            app.put("alvoSdk", ai.targetSdkVersion);
            app.put("sistema", sistema);
            app.put("depuravel", (ai.flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
            app.put("instaladoEm", p.firstInstallTime);
            app.put("atualizadoEm", p.lastUpdateTime);
            app.put("instalador", instalador(pm, p.packageName));
            app.put("categoria", categoria(ai));
            app.put("acessibilidade", acessibilidade.contains(p.packageName));
            app.put("notificacoes", notificacoes.contains(p.packageName));
            app.put("administrador", administradores.contains(p.packageName));
            app.put("smsPadrao", p.packageName.equals(smsPadrao));
            app.put("discadorPadrao", p.packageName.equals(discadorPadrao));
            app.put("sobreposicao", sobreposicao(appOps, ai.uid, p.packageName));

            JSArray perms = new JSArray();
            if (p.requestedPermissions != null) {
                for (int i = 0; i < p.requestedPermissions.length; i++) {
                    boolean concedida = p.requestedPermissionsFlags != null
                        && (p.requestedPermissionsFlags[i] & PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0;
                    JSObject perm = new JSObject();
                    perm.put("nome", p.requestedPermissions[i]);
                    perm.put("concedida", concedida);
                    perms.put(perm);
                }
            }
            app.put("permissoes", perms);
            app.put("icone", icone(pm, ai));
            lista.put(app);
        }
        return lista;
    }

    private static Set<String> pacotesDoAjuste(String valor) {
        Set<String> s = new HashSet<>();
        if (valor == null || valor.isEmpty()) return s;
        for (String parte : valor.split(":")) {
            ComponentName c = ComponentName.unflattenFromString(parte);
            if (c != null) s.add(c.getPackageName());
        }
        return s;
    }

    private static String instalador(PackageManager pm, String pacote) {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                InstallSourceInfo info = pm.getInstallSourceInfo(pacote);
                return info.getInstallingPackageName();
            }
            return pm.getInstallerPackageName(pacote);
        } catch (Exception e) {
            return null;
        }
    }

    private static String categoria(ApplicationInfo ai) {
        switch (ai.category) {
            case ApplicationInfo.CATEGORY_GAME: return "game";
            case ApplicationInfo.CATEGORY_AUDIO: return "audio";
            case ApplicationInfo.CATEGORY_VIDEO: return "video";
            case ApplicationInfo.CATEGORY_IMAGE: return "image";
            case ApplicationInfo.CATEGORY_SOCIAL: return "social";
            case ApplicationInfo.CATEGORY_NEWS: return "news";
            case ApplicationInfo.CATEGORY_MAPS: return "maps";
            case ApplicationInfo.CATEGORY_PRODUCTIVITY: return "productivity";
            default: return null;
        }
    }

    private static boolean sobreposicao(AppOpsManager appOps, int uid, String pacote) {
        if (appOps == null) return false;
        try {
            int modo = Build.VERSION.SDK_INT >= 29
                ? appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, uid, pacote)
                : appOps.checkOpNoThrow(AppOpsManager.OPSTR_SYSTEM_ALERT_WINDOW, uid, pacote);
            return modo == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    // Ícone pequeno (96 px) em PNG base64, só para mostrar na lista.
    private static String icone(PackageManager pm, ApplicationInfo ai) {
        try {
            Drawable d = pm.getApplicationIcon(ai);
            int lado = 96;
            Bitmap bmp = Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bmp);
            d.setBounds(0, 0, lado, lado);
            d.draw(canvas);
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.PNG, 100, saida);
            return Base64.encodeToString(saida.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return null;
        }
    }

    // SHA-256 do APK principal de um app instalado. Lê o arquivo só para calcular o código.
    @PluginMethod
    public void hashApp(PluginCall call) {
        final String pacote = call.getString("pacote", "");
        if (!PACOTE.matcher(pacote).matches()) {
            call.reject("Pacote inválido.");
            return;
        }
        getBridge().execute(() -> {
            try {
                ApplicationInfo ai = getContext().getPackageManager().getApplicationInfo(pacote, 0);
                File apk = new File(ai.sourceDir);
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                try (InputStream in = new FileInputStream(apk)) {
                    byte[] buf = new byte[1 << 16];
                    int n;
                    while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
                }
                StringBuilder hex = new StringBuilder();
                for (byte b : md.digest()) hex.append(String.format("%02x", b));
                JSObject r = new JSObject();
                r.put("codigo", hex.toString());
                r.put("tamanho", apk.length());
                r.put("partes", ai.splitSourceDirs == null ? 0 : ai.splitSourceDirs.length);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Não consegui ler o APK desse app.");
            }
        });
    }

    @PluginMethod
    public void aparelho(PluginCall call) {
        Context ctx = getContext();
        JSObject r = new JSObject();
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("versao", Build.VERSION.RELEASE);
        r.put("correcao", Build.VERSION.SECURITY_PATCH);
        r.put("fabricante", Build.MANUFACTURER);
        r.put("modelo", Build.MODEL);
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null) r.put("bloqueioDeTela", km.isDeviceSecure());
        r.put("opcoesDev", Settings.Global.getInt(ctx.getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1);
        r.put("depuracaoUsb", Settings.Global.getInt(ctx.getContentResolver(), Settings.Global.ADB_ENABLED, 0) == 1);
        r.put("chavesDeTeste", Build.TAGS != null && Build.TAGS.contains("test-keys"));
        JSArray root = new JSArray();
        String[] caminhos = { "/system/bin/su", "/system/xbin/su", "/sbin/su", "/system/app/Superuser.apk", "/data/adb/magisk", "/data/local/bin/su", "/data/local/xbin/su" };
        for (String c : caminhos) if (new File(c).exists()) root.put(c);
        r.put("sinaisDeRoot", root);
        DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
        if (dpm != null) {
            int st = dpm.getStorageEncryptionStatus();
            if (st != DevicePolicyManager.ENCRYPTION_STATUS_UNSUPPORTED) {
                r.put("criptografia", st == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE || st == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_PER_USER
                    || st == DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_DEFAULT_KEY);
            }
        }
        // Apps com a permissão "instalar apps desconhecidos" ligada.
        JSArray instalam = new JSArray();
        try {
            PackageManager pm = ctx.getPackageManager();
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            for (PackageInfo p : pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)) {
                if (p.requestedPermissions == null || p.applicationInfo == null) continue;
                if ((p.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0) continue;
                boolean pede = false;
                for (String s : p.requestedPermissions) if ("android.permission.REQUEST_INSTALL_PACKAGES".equals(s)) pede = true;
                if (!pede || appOps == null) continue;
                int modo = Build.VERSION.SDK_INT >= 29
                    ? appOps.unsafeCheckOpNoThrow("android:request_install_packages", p.applicationInfo.uid, p.packageName)
                    : appOps.checkOpNoThrow("android:request_install_packages", p.applicationInfo.uid, p.packageName);
                if (modo == AppOpsManager.MODE_ALLOWED) instalam.put(String.valueOf(pm.getApplicationLabel(p.applicationInfo)));
            }
        } catch (Exception ignorado) {
            // Sem essa informação, o item simplesmente não aparece.
        }
        r.put("appsQueInstalam", instalam);
        call.resolve(r);
    }

    // Abre a página do app nos ajustes do Android (desligar permissões ou desinstalar).
    @PluginMethod
    public void abrirApp(PluginCall call) {
        String pacote = call.getString("pacote", "");
        if (!PACOTE.matcher(pacote).matches()) {
            call.reject("Pacote inválido.");
            return;
        }
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pacote, null));
        abrir(call, i);
    }

    // ---------- Proteção de links (VPN local, veja ProtecaoVpnService) ----------

    @PluginMethod
    public void estadoProtecao(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(ProtecaoVpnService.PREFS, Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        r.put("ligada", ProtecaoVpnService.estaLigada());
        r.put("bloqueados", p.getInt("bloqueados", 0));
        try {
            r.put("recentes", new JSArray(p.getString("recentes", "[]")));
        } catch (Exception e) {
            r.put("recentes", new JSArray());
        }
        call.resolve(r);
    }

    // Pede a permissão de VPN do Android (só na primeira vez) e liga a proteção.
    @PluginMethod
    public void ligarProtecao(PluginCall call) {
        Intent pedido = VpnService.prepare(getContext());
        if (pedido != null) {
            startActivityForResult(call, pedido, "depoisDaPermissaoVpn");
            return;
        }
        iniciarProtecao(call);
    }

    @ActivityCallback
    private void depoisDaPermissaoVpn(PluginCall call, ActivityResult resultado) {
        if (call == null) return;
        if (resultado.getResultCode() == android.app.Activity.RESULT_OK) iniciarProtecao(call);
        else call.reject("A permissão de VPN não foi dada.");
    }

    private void iniciarProtecao(PluginCall call) {
        try {
            getContext().startService(new Intent(getContext(), ProtecaoVpnService.class));
            call.resolve(new JSObject().put("ligada", true));
        } catch (Exception e) {
            call.reject("Não consegui ligar a proteção.");
        }
    }

    @PluginMethod
    public void desligarProtecao(PluginCall call) {
        Intent i = new Intent(getContext(), ProtecaoVpnService.class);
        i.setAction(ProtecaoVpnService.PARAR);
        try {
            getContext().startService(i);
        } catch (Exception ignorado) { }
        call.resolve(new JSObject().put("ligada", false));
    }

    // Abre a desinstalação do Android para o app. O sistema mostra a confirmação; a Segurança não remove nada sozinha.
    @PluginMethod
    public void desinstalar(PluginCall call) {
        String pacote = call.getString("pacote", "");
        if (!PACOTE.matcher(pacote).matches() || pacote.equals(getContext().getPackageName())) {
            call.reject("Pacote inválido.");
            return;
        }
        Intent i = new Intent(Intent.ACTION_DELETE, Uri.fromParts("package", pacote, null));
        abrir(call, i);
    }

    @PluginMethod
    public void abrirAjuste(PluginCall call) {
        String qual = call.getString("qual", "");
        String acao;
        switch (qual) {
            case "bloqueio": acao = Settings.ACTION_SECURITY_SETTINGS; break;
            case "desenvolvedor": acao = Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS; break;
            case "fontes": acao = Build.VERSION.SDK_INT >= 26 ? Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES : Settings.ACTION_SECURITY_SETTINGS; break;
            case "atualizacao": acao = Settings.ACTION_DEVICE_INFO_SETTINGS; break;
            default: acao = Settings.ACTION_SECURITY_SETTINGS;
        }
        abrir(call, new Intent(acao));
    }

    // Só abre a página de um resultado no VirusTotal, no navegador do sistema.
    @PluginMethod
    public void abrirLink(PluginCall call) {
        String url = call.getString("url", "");
        if (!LINK_VT.matcher(url).matches()) {
            call.reject("Endereço não permitido.");
            return;
        }
        abrir(call, new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
    }

    private void abrir(PluginCall call, Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            try {
                Intent seguranca = new Intent(Settings.ACTION_SETTINGS);
                seguranca.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(seguranca);
                call.resolve();
            } catch (Exception e2) {
                call.reject("Não consegui abrir os ajustes.");
            }
        }
    }
}
