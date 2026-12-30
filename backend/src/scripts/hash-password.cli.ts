import { createInterface } from 'readline';
import { runHashPassword } from './hash-password';

/** Reads a line without echoing it, so the password stays out of the screen and shell history. */
function promptHidden(): Promise<string> {
    return new Promise((resolve) => {
        const rl = createInterface({
            input: process.stdin,
            output: process.stdout,
            terminal: true,
        });
        const prompt = 'Password : ';
        // readline has no public "mute" option: silence its echo while the line is typed, but let
        // the prompt through. It must go through readline: on a terminal, `question` redraws the
        // line and would erase a prompt written straight to stdout.
        (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text) => {
            if (text.startsWith(prompt)) process.stdout.write(prompt);
        };
        let answered = false;
        rl.question(prompt, (answer) => {
            answered = true;
            rl.close();
            process.stdout.write('\n');
            resolve(answer);
        });
        // Ctrl+C or end of input before any line: resolve empty, so the usage is printed.
        rl.on('close', () => {
            if (!answered) resolve('');
        });
    });
}

// CLI output on purpose (not the Nest Logger): the hash must be printed alone to be copied.
void runHashPassword(process.argv.slice(2), promptHidden, (line) =>
    process.stdout.write(`${line}\n`),
).then((exitCode) => {
    process.exitCode = exitCode;
});
