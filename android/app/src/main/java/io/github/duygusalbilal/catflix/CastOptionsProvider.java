package io.github.duygusalbilal.catflix;

import android.content.Context;

import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.framework.CastOptions;
import com.google.android.gms.cast.framework.OptionsProvider;
import com.google.android.gms.cast.framework.SessionProvider;
import com.google.android.gms.cast.framework.media.CastMediaOptions;

import java.util.List;

/** Google Cast ayarları. Alıcı uygulama kimliği sayfadan (js/tv/cast-config.js) gelir ve saklanır. */
public class CastOptionsProvider implements OptionsProvider {
    static final String PREFS = "catflix_cast";

    @Override
    public CastOptions getCastOptions(Context context) {
        String id = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString("app_id", CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID);
        CastMediaOptions media = new CastMediaOptions.Builder().setNotificationOptions(null).build();
        return new CastOptions.Builder()
                .setReceiverApplicationId(id)
                .setCastMediaOptions(media)
                .setResumeSavedSession(true)
                .setStopReceiverApplicationWhenEndingSession(true)
                .build();
    }

    @Override
    public List<SessionProvider> getAdditionalSessionProviders(Context context) { return null; }
}
