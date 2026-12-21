"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applySkinChrome = applySkinChrome;
const CHROME = {
    classic: { background: '#F7F5F0', selected: '#7C5E1E', tabBackground: '#FFFFFF' },
    oriental: { background: '#F3EFE5', selected: '#8F382B', tabBackground: '#FAF7EF' },
    minimal: { background: '#FFFFFF', selected: '#43536A', tabBackground: '#FFFFFF' },
};
/** Apply the active skin to the native navigation chrome as well as page content. */
function applySkinChrome(skin) {
    const palette = CHROME[skin] || CHROME.classic;
    try {
        wx.setNavigationBarColor({
            frontColor: '#000000',
            backgroundColor: palette.background,
            animation: { duration: 150, timingFunc: 'easeInOut' },
        });
        wx.setBackgroundColor({
            backgroundColor: palette.background,
            backgroundColorTop: palette.background,
            backgroundColorBottom: palette.background,
        });
        wx.setTabBarStyle({
            color: '#6F6A5E',
            selectedColor: palette.selected,
            backgroundColor: palette.tabBackground,
            borderStyle: 'black',
        });
    }
    catch (err) {
        // Keep page rendering available on older WeChat base libraries.
    }
}
