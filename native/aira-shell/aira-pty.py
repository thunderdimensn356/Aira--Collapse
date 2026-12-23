import fcntl, os, pty, select, struct, sys, termios

# Command ko asli terminal (PTY) deta hai: aira-pty cols rows command...
cols, rows = int(sys.argv[1]), int(sys.argv[2])
pid, fd = pty.fork()
if pid == 0:
    fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
    os.execv(sys.argv[3], sys.argv[3:])

sources = [0, fd]
while True:
    ready = select.select(sources, [], [], 0.2)[0]
    if fd in ready:
        try:
            data = os.read(fd, 4096)
        except OSError:
            break
        if not data:
            break
        os.write(1, data)
    if 0 in ready:
        data = os.read(0, 4096)
        if data:
            os.write(fd, data)
        else:
            sources = [fd]
    if not ready and os.waitpid(pid, os.WNOHANG)[0]:
        sys.exit(0)
status = os.waitpid(pid, 0)[1]
sys.exit(os.waitstatus_to_exitcode(status) % 256)
