module.exports = {
    exec: function (command, cwd, success, error) {
        cordova.exec(success, error, "AiraShell", "exec", [command, cwd || ""]);
    }
};
