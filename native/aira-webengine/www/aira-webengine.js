var AiraWeb = {

    fetchPage: function (url, success, error) {

        if (typeof url !== "string" || !url.trim()) {
            if (error) error("A valid URL is required.");
            return;
        }

        cordova.exec(
            success,
            error,
            "AiraWeb",
            "fetchPage",
            [url.trim()]
        );
    }
};

module.exports = AiraWeb;
