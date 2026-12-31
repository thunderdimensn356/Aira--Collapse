function call(action, args) {
    return function (success, error) {
        cordova.exec(success, error, "AiraWeb", action, args);
    };
}

var AiraWeb = {
    fetchPage: function (url, success, error) { call("fetchPage", [url])(success, error); },
    fetchImage: function (url, success, error) { call("fetchImage", [url])(success, error); },
    fetchBrave: function (url, key, success, error) { call("fetchBrave", [url, key])(success, error); },
    openUrl: function (url, success, error) { call("openUrl", [url])(success, error); },
    saveFile: function (name, base64, mime, success, error) { call("saveFile", [name, base64, mime])(success, error); },
    openFile: function (uri, mime, success, error) { call("openFile", [uri, mime])(success, error); },
    shareFile: function (uri, mime, success, error) { call("shareFile", [uri, mime])(success, error); }
};

module.exports = AiraWeb;
