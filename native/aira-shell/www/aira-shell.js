module.exports = {
    stream: function (command, cwd, success, error) {
        cordova.exec(success, error, "AiraShell", "stream", [command, cwd || ""]);
    },
    stop: function () {
        cordova.exec(null, null, "AiraShell", "stop", []);
    },
    exec: function (command, cwd, success, error) {
        cordova.exec(success, error, "AiraShell", "exec", [command, cwd || ""]);
    }
};
