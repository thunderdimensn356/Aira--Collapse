var AiraWeb = {

    /**
     * Fetch a page or search result.
     * @param {string} url
     * @param {function} success
     * @param {function} error
     * @param {string} [mode="search"]  "search" | "page"
     */
    fetchPage: function (url, success, error, mode) {
        if (typeof url !== "string" || !url.trim()) {
            if (error) error("A valid URL is required.");
            return;
        }
        cordova.exec(
            success,
            error,
            "AiraWeb",
            "fetchPage",
            [url.trim(), (mode || "search")]
        );
    },

    /**
     * Fetch a public image and return base64 + data URL.
     * @param {string} url
     * @param {function} success  receives {url, contentType, size, base64, dataUrl}
     * @param {function} error
     */
    fetchImage: function (url, success, error) {
        if (typeof url !== "string" || !url.trim()) {
            if (error) error("A valid image URL is required.");
            return;
        }
        cordova.exec(
            success,
            error,
            "AiraWeb",
            "fetchImage",
            [url.trim()]
        );
    }
};

module.exports = AiraWeb;
