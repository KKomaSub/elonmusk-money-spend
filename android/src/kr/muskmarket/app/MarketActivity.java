package kr.muskmarket.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONException;
import org.json.JSONObject;

public final class MarketActivity extends Activity {
    private static final String SITE = "https://musk-market.pages.dev";
    private static final String CHANNEL = "musk-receipts";
    private static final String OPEN_ORDERS = "kr.muskmarket.app.OPEN_ORDERS";
    private static final int NOTIFICATIONS = 1;
    private static final int LOCATION = 2;

    private WebView browser;
    private LinearLayout offline;
    private WebMessagePort port;
    private int notificationRequest;
    private GeolocationPermissions.Callback locationRequest;
    private String locationOrigin;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        createNotificationChannel();

        FrameLayout content = new FrameLayout(this);
        browser = new WebView(this);
        browser.setBackgroundColor(Color.WHITE);
        WebSettings web = browser.getSettings();
        web.setJavaScriptEnabled(true);
        web.setDomStorageEnabled(true);
        web.setGeolocationEnabled(true);
        web.setAllowFileAccess(false);
        web.setAllowContentAccess(false);
        web.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        browser.setWebViewClient(new MarketClient());
        browser.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (!trusted(Uri.parse(origin)) || locationRequest != null) {
                    callback.invoke(origin, false, false);
                    return;
                }
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                    return;
                }
                locationOrigin = origin;
                locationRequest = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION);
            }
        });

        offline = new LinearLayout(this);
        offline.setBackgroundColor(Color.WHITE);
        offline.setOrientation(LinearLayout.VERTICAL);
        offline.setGravity(Gravity.CENTER);
        TextView message = new TextView(this);
        message.setText("페이지를 불러올 수 없습니다.");
        message.setTextSize(17);
        Button retry = new Button(this);
        retry.setText("다시 시도");
        retry.setOnClickListener(view -> {
            offline.setVisibility(View.GONE);
            browser.reload();
        });
        offline.addView(message);
        offline.addView(retry);
        offline.setVisibility(View.GONE);
        content.addView(browser, new FrameLayout.LayoutParams(-1, -1));
        content.addView(offline, new FrameLayout.LayoutParams(-1, -1));
        setContentView(content);

        if (OPEN_ORDERS.equals(getIntent().getAction())) {
            browser.loadUrl(SITE + "/#/orders");
        } else if (state == null || browser.restoreState(state) == null) {
            browser.loadUrl(SITE + "/");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (OPEN_ORDERS.equals(intent.getAction())) browser.loadUrl(SITE + "/#/orders");
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        browser.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override
    public void onBackPressed() {
        if (offline.getVisibility() == View.VISIBLE) {
            if (browser.canGoBack()) {
                offline.setVisibility(View.GONE);
                browser.goBack();
            } else {
                super.onBackPressed();
            }
            return;
        }
        browser.evaluateJavascript(
            "(() => { const d = document.querySelector('dialog[open]'); if (!d) return false; d.close(); return true; })()",
            handled -> {
                if ("true".equals(handled)) return;
                if (browser.canGoBack()) browser.goBack();
                else super.onBackPressed();
            });
    }

    @Override
    protected void onDestroy() {
        closePort();
        browser.destroy();
        super.onDestroy();
    }

    private static boolean trusted(Uri url) {
        return "https".equals(url.getScheme()) && "musk-market.pages.dev".equals(url.getHost())
            && url.getUserInfo() == null && (url.getPort() == -1 || url.getPort() == 443);
    }

    private final class MarketClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (trusted(url)) return false;
            if (request.isForMainFrame() && request.hasGesture() && "https".equals(url.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException ignored) {
                    Toast.makeText(MarketActivity.this, "링크를 열 수 없습니다.", Toast.LENGTH_SHORT).show();
                }
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            closePort();
            offline.setVisibility(View.GONE);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (trusted(Uri.parse(url)) && offline.getVisibility() == View.GONE) connectNotifications();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
        }
    }

    private void closePort() {
        if (port != null) {
            port.close();
            port = null;
        }
        notificationRequest = 0;
    }

    private void connectNotifications() {
        closePort();
        WebMessagePort[] channel = browser.createWebMessageChannel();
        port = channel[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort source, WebMessage message) {
                if (source != port || browser.getUrl() == null || !trusted(Uri.parse(browser.getUrl()))) return;
                handleNativeMessage(message.getData());
            }
        });
        browser.postWebMessage(new WebMessage("musk-market-android", new WebMessagePort[]{channel[1]}), Uri.parse(SITE));
        reply(0, false);
    }

    private void handleNativeMessage(String data) {
        if (data == null || data.length() > 4096) return;
        try {
            JSONObject message = new JSONObject(data);
            int id = message.optInt("id");
            if (id <= 0) return;
            switch (message.optString("type")) {
                case "permission":
                    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED && notificationRequest == 0) {
                        notificationRequest = id;
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATIONS);
                    } else {
                        reply(id, false);
                    }
                    break;
                case "notification":
                    reply(id, showReceipt(message));
                    break;
                case "status":
                    reply(id, false);
                    break;
                default:
                    break;
            }
        } catch (JSONException ignored) {
            // Reject malformed messages.
        }
    }

    private String notificationStatus() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) {
            return getPreferences(MODE_PRIVATE).getBoolean("notification-asked", false) ? "denied" : "ready";
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 24 && !manager.areNotificationsEnabled()) return "denied";
        if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL).getImportance()
            == NotificationManager.IMPORTANCE_NONE) return "denied";
        return "enabled";
    }

    private void reply(int id, boolean sent) {
        if (port == null) return;
        try {
            JSONObject result = new JSONObject();
            result.put("id", id);
            result.put("status", notificationStatus());
            result.put("sent", sent);
            port.postMessage(new WebMessage(result.toString()));
        } catch (JSONException | IllegalStateException ignored) {
            // The page may have navigated away.
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "결제 알림", NotificationManager.IMPORTANCE_DEFAULT));
    }

    private boolean showReceipt(JSONObject message) {
        if (!"enabled".equals(notificationStatus())) return false;
        String title = message.optString("title");
        String body = message.optString("body");
        String tag = message.optString("tag");
        if (title.isEmpty() || title.length() > 160 || body.length() > 320 || !tag.matches("musk-order-[0-9a-f-]{36}")) return false;

        Intent open = new Intent(this, MarketActivity.class)
            .setAction(OPEN_ORDERS)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent target = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder receipt = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, CHANNEL)
            : new Notification.Builder(this);
        receipt.setSmallIcon(R.drawable.notification_icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setContentIntent(target)
            .setAutoCancel(true);
        try {
            getSystemService(NotificationManager.class).notify(tag, 1, receipt.build());
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == NOTIFICATIONS) {
            if (results.length > 0) getPreferences(MODE_PRIVATE).edit().putBoolean("notification-asked", true).apply();
            reply(notificationRequest, false);
            notificationRequest = 0;
        }
        if (request == LOCATION && locationRequest != null) {
            boolean granted = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            locationRequest.invoke(locationOrigin, granted, false);
            locationRequest = null;
            locationOrigin = null;
        }
    }
}
