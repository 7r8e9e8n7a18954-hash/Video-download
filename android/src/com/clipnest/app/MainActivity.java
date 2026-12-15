package com.clipnest.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.text.InputType;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

/**
 * A small, dependency-free WebView shell around the ClipNest web app.
 *
 * The app intentionally keeps all downloading on the ClipNest server, where
 * yt-dlp and ffmpeg can merge video and audio. This activity only needs to
 * render the responsive site, hand file downloads to Android's DownloadManager,
 * and open unrelated links in the user's browser.
 */
public class MainActivity extends Activity {

    private static final String TAG = "ClipNest";
    private static final String PREFS = "clipnest";
    private static final String PREF_URL = "server_url";
    private static final String DEFAULT_URL =
            "https://ideal-broccoli-pjv6jqpjxj9p3rqq5-3000.app.github.dev/";

    private static final int REQ_STORAGE = 41;
    private static final int REQ_NOTIFICATIONS = 42;

    private static final int COLOR_BG = Color.rgb(10, 14, 13);
    private static final int COLOR_BAR = Color.rgb(11, 16, 14);
    private static final int COLOR_LIME = Color.rgb(163, 230, 53);
    private static final int COLOR_TEXT = Color.rgb(236, 242, 238);
    private static final int COLOR_MUTED = Color.rgb(148, 163, 154);

    private WebView webView;
    private ProgressBar progress;
    private SharedPreferences prefs;
    private String serverUrl = DEFAULT_URL;
    private long lastBackPress;
    private PendingDownload pendingDownload;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        window.setStatusBarColor(COLOR_BG);
        window.setNavigationBarColor(COLOR_BG);
        if (Build.VERSION.SDK_INT >= 23) {
            window.getDecorView().setSystemUiVisibility(0);
        }

        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        serverUrl = prefs.getString(PREF_URL, DEFAULT_URL);
        if (serverUrl == null || serverUrl.trim().isEmpty()) serverUrl = DEFAULT_URL;

        buildInterface();
        requestNotificationPermission();
        webView.loadUrl(serverUrl);
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_NOTIFICATIONS);
        }
    }

    private void buildInterface() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(COLOR_BG);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        root.addView(buildTopBar(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setProgress(0);
        progress.setProgressTintList(ColorStateList.valueOf(COLOR_LIME));
        progress.setBackgroundColor(Color.rgb(28, 38, 32));
        progress.setVisibility(View.GONE);
        root.addView(progress, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

        webView = new WebView(this);
        webView.setBackgroundColor(COLOR_BG);
        webView.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        configureWebView();
        root.addView(webView);

        setContentView(root);
    }

    private View buildTopBar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(16), dp(7), dp(6), dp(7));
        bar.setBackgroundColor(COLOR_BAR);

        TextView title = new TextView(this);
        title.setText("ClipNest");
        title.setTextColor(COLOR_LIME);
        title.setTextSize(19);
        title.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(title, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView home = barButton("Home");
        home.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                webView.loadUrl(serverUrl);
            }
        });
        bar.addView(home);

        TextView menu = barButton("\u22EE");
        menu.setTextSize(24);
        menu.setPadding(dp(14), 0, dp(14), dp(2));
        menu.setContentDescription("Menu");
        menu.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showMenu();
            }
        });
        bar.addView(menu);

        return bar;
    }

    private TextView barButton(String label) {
        TextView button = new TextView(this);
        button.setText(label);
        button.setTextColor(COLOR_TEXT);
        button.setTextSize(14);
        button.setGravity(Gravity.CENTER);
        button.setPadding(dp(10), dp(8), dp(10), dp(8));
        button.setClickable(true);
        button.setFocusable(true);
        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.TRANSPARENT);
        background.setCornerRadius(dp(10));
        button.setBackground(background);
        return button;
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUserAgentString(settings.getUserAgentString() + " ClipNestApp/1.0");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl().toString());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                progress.setVisibility(View.VISIBLE);
                progress.setProgress(0);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
                CookieManager.getInstance().flush();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                if (request.isForMainFrame()) {
                    showErrorPage(String.valueOf(error.getDescription()));
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request,
                                            android.webkit.WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) {
                    showErrorPage("Server returned HTTP " + response.getStatusCode() + ".");
                }
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent,
                                        String contentDisposition, String mimeType,
                                        long contentLength) {
                enqueueDownload(url, userAgent, contentDisposition, mimeType);
            }
        });
    }

    private boolean handleUrl(String url) {
        if (url == null) return true;
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        if (scheme == null) return true;
        scheme = scheme.toLowerCase(Locale.US);

        if ("http".equals(scheme) || "https".equals(scheme)) {
            if (isServerHost(uri)) return false;
            openExternal(url);
            return true;
        }

        if ("mailto".equals(scheme) || "tel".equals(scheme) || "sms".equals(scheme)) {
            openExternal(url);
            return true;
        }

        if ("intent".equals(scheme)) {
            try {
                Intent intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                startActivity(intent);
            } catch (Exception error) {
                toast("No app can open this link.");
            }
            return true;
        }

        return true;
    }

    private boolean isServerHost(Uri uri) {
        Uri base = Uri.parse(serverUrl);
        String baseHost = base.getHost();
        String host = uri.getHost();
        return baseHost != null && host != null && baseHost.equalsIgnoreCase(host);
    }

    private void openExternal(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException error) {
            toast("No app can open this link.");
        }
    }

    private void enqueueDownload(String url, String userAgent,
                                 String contentDisposition, String mimeType) {
        if (url == null || (!url.startsWith("http://") && !url.startsWith("https://"))) {
            toast("This link cannot be downloaded directly.");
            return;
        }

        PendingDownload download =
                new PendingDownload(url, userAgent, contentDisposition, mimeType);

        if (Build.VERSION.SDK_INT <= 28
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
            pendingDownload = download;
            requestPermissions(
                    new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE},
                    REQ_STORAGE);
            return;
        }

        startDownload(download, false);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_STORAGE) return;

        PendingDownload download = pendingDownload;
        pendingDownload = null;
        if (download == null) return;

        boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        startDownload(download, !granted);
        if (!granted) {
            toast("Saving to the app's Downloads folder.");
        }
    }

    private void startDownload(PendingDownload download, boolean privateOnly) {
        String filename = sanitizeFilename(URLUtil.guessFileName(
                download.url, download.contentDisposition, download.mimeType));
        String extension = extensionForMime(download.mimeType);
        if (!filename.toLowerCase(Locale.US).endsWith(extension) && !extension.isEmpty()) {
            filename += extension;
        }

        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(download.url));
        if (download.mimeType != null && !download.mimeType.isEmpty()) {
            request.setMimeType(download.mimeType);
        }
        if (download.userAgent != null) {
            request.addRequestHeader("User-Agent", download.userAgent);
        }
        String cookie = CookieManager.getInstance().getCookie(download.url);
        if (cookie != null) request.addRequestHeader("Cookie", cookie);

        request.setTitle(filename);
        request.setDescription("ClipNest download");
        request.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
        request.setAllowedOverMetered(true);
        request.setAllowedOverRoaming(false);

        try {
            if (privateOnly) {
                request.setDestinationInExternalFilesDir(
                        this, Environment.DIRECTORY_DOWNLOADS, filename);
            } else {
                request.setDestinationInExternalPublicDir(
                        Environment.DIRECTORY_DOWNLOADS, filename);
            }
        } catch (Exception error) {
            Log.w(TAG, "Public Downloads unavailable, using app storage", error);
            request.setDestinationInExternalFilesDir(
                    this, Environment.DIRECTORY_DOWNLOADS, filename);
        }

        try {
            DownloadManager manager =
                    (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) {
                toast("Downloads are unavailable on this device.");
                return;
            }
            manager.enqueue(request);
            toast("Download started. Check your notifications.");
        } catch (Exception error) {
            Log.e(TAG, "Could not start download", error);
            toast("Could not start the download.");
        }
    }

    private String sanitizeFilename(String name) {
        if (name == null || name.trim().isEmpty()) return "clipnest-download";
        String cleaned = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (cleaned.isEmpty() || ".".equals(cleaned) || "..".equals(cleaned)) {
            cleaned = "clipnest-download";
        }
        if (cleaned.length() > 120) {
            int dot = cleaned.lastIndexOf('.');
            if (dot > 0 && cleaned.length() - dot <= 10) {
                cleaned = cleaned.substring(0, 120 - (cleaned.length() - dot))
                        + cleaned.substring(dot);
            } else {
                cleaned = cleaned.substring(0, 120);
            }
        }
        return cleaned;
    }

    private String extensionForMime(String mimeType) {
        if (mimeType == null) return "";
        String mime = mimeType.toLowerCase(Locale.US);
        if (mime.contains("mp4")) return ".mp4";
        if (mime.contains("mpeg") || mime.contains("mp3")) return ".mp3";
        if (mime.contains("webm")) return ".webm";
        if (mime.contains("quicktime")) return ".mov";
        if (mime.contains("matroska")) return ".mkv";
        return "";
    }

    private void showMenu() {
        final String[] items = new String[]{
                "Reload page",
                "Go to home",
                "Open in browser",
                "Change server URL",
                "About ClipNest"
        };

        new AlertDialog.Builder(this)
                .setTitle("ClipNest")
                .setItems(items, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        switch (which) {
                            case 0:
                                webView.reload();
                                break;
                            case 1:
                                webView.loadUrl(serverUrl);
                                break;
                            case 2:
                                String current = webView.getUrl();
                                if (current != null) openExternal(current);
                                break;
                            case 3:
                                showUrlDialog();
                                break;
                            case 4:
                                showAbout();
                                break;
                        }
                    }
                })
                .show();
    }

    private void showUrlDialog() {
        final EditText input = new EditText(this);
        input.setText(serverUrl);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSelectAllOnFocus(true);

        LinearLayout wrapper = new LinearLayout(this);
        wrapper.setPadding(dp(20), dp(4), dp(20), 0);
        wrapper.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        final AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Server URL")
                .setMessage("Enter the public ClipNest address, starting with https:// or http://.")
                .setView(wrapper)
                .setPositiveButton("Save", null)
                .setNeutralButton("Reset", null)
                .setNegativeButton("Cancel", null)
                .create();

        dialog.setOnShowListener(new DialogInterface.OnShowListener() {
            @Override
            public void onShow(DialogInterface ignored) {
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(
                        new View.OnClickListener() {
                            @Override
                            public void onClick(View view) {
                                String value = input.getText().toString().trim();
                                Uri parsed = Uri.parse(value);
                                String scheme = parsed.getScheme();
                                if (parsed.getHost() == null || scheme == null
                                        || (!"http".equalsIgnoreCase(scheme)
                                        && !"https".equalsIgnoreCase(scheme))) {
                                    toast("Enter a valid http:// or https:// URL.");
                                    return;
                                }
                                if (!value.endsWith("/")) value += "/";
                                serverUrl = value;
                                prefs.edit().putString(PREF_URL, serverUrl).apply();
                                dialog.dismiss();
                                webView.loadUrl(serverUrl);
                            }
                        });

                dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(
                        new View.OnClickListener() {
                            @Override
                            public void onClick(View view) {
                                serverUrl = DEFAULT_URL;
                                prefs.edit().putString(PREF_URL, serverUrl).apply();
                                dialog.dismiss();
                                webView.loadUrl(serverUrl);
                            }
                        });
            }
        });

        dialog.show();
    }

    private void showAbout() {
        new AlertDialog.Builder(this)
                .setTitle("ClipNest 1.0")
                .setMessage("Save video and audio from YouTube, Instagram, Facebook, "
                        + "TikTok, Telegram, and Pinterest.\n\n"
                        + "Downloads are prepared by your ClipNest server. "
                        + "Keep the server running while downloading.\n\nServer:\n" + serverUrl)
                .setPositiveButton("OK", null)
                .show();
    }

    private void showErrorPage(String reason) {
        progress.setVisibility(View.GONE);
        String safeUrl = escapeHtml(serverUrl);
        String jsUrl = serverUrl.replace("\\", "\\\\").replace("'", "\\'");
        String html = "<!doctype html><html><head><meta charset=\"utf-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<style>"
                + "body{margin:0;min-height:100vh;display:flex;align-items:center;"
                + "justify-content:center;background:#0a0e0d;color:#ecf2ee;"
                + "font-family:system-ui,-apple-system,sans-serif;padding:24px}"
                + ".card{max-width:420px;text-align:center}"
                + "h1{font-size:24px;margin:0 0 12px;color:#a3e635}"
                + "p{line-height:1.6;color:#94a39a;margin:0 0 18px}"
                + "button{background:#a3e635;color:#0a0e0d;border:0;border-radius:12px;"
                + "padding:14px 24px;font-size:16px;font-weight:700}"
                + "small{display:block;margin-top:18px;color:#66756c;word-break:break-all}"
                + "</style></head><body><div class=\"card\">"
                + "<h1>Connection problem</h1>"
                + "<p>Could not reach the ClipNest server. Check your internet connection "
                + "and make sure the server is running.</p>"
                + "<p><small>" + escapeHtml(reason) + "<br>" + safeUrl + "</small></p>"
                + "<button onclick=\"location.href='" + jsUrl + "'\">Try again</button>"
                + "</div></body></html>";
        webView.loadDataWithBaseURL(serverUrl, html, "text/html", "UTF-8", null);
    }

    private String escapeHtml(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPress < 2000) {
            super.onBackPressed();
        } else {
            lastBackPress = now;
            toast("Press back again to exit");
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private static final class PendingDownload {
        final String url;
        final String userAgent;
        final String contentDisposition;
        final String mimeType;

        PendingDownload(String url, String userAgent, String contentDisposition, String mimeType) {
            this.url = url;
            this.userAgent = userAgent;
            this.contentDisposition = contentDisposition;
            this.mimeType = mimeType;
        }
    }
}
