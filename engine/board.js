(function () {
    window.ChessEngine = window.ChessEngine || {};

    class ChessBoard {
        constructor() {
            this.board = [];
            this.turn = 'w';
            this.castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
            this.enPassantSquare = null;
            this.halfMoveClock = 0;
            this.fullMoveNumber = 1;
            this.moveHistory = [];
            this.init();
        }

        init() {
            this.board = [
                ['bR','bN','bB','bQ','bK','bB','bN','bR'],
                ['bP','bP','bP','bP','bP','bP','bP','bP'],
                [null,null,null,null,null,null,null,null],
                [null,null,null,null,null,null,null,null],
                [null,null,null,null,null,null,null,null],
                [null,null,null,null,null,null,null,null],
                ['wP','wP','wP','wP','wP','wP','wP','wP'],
                ['wR','wN','wB','wQ','wK','wB','wN','wR'],
            ];
            this.turn = 'w';
            this.castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
            this.enPassantSquare = null;
            this.halfMoveClock = 0;
            this.fullMoveNumber = 1;
            this.moveHistory = [];
        }

        clone() {
            const c = new ChessBoard();
            c.board = this.board.map(r => [...r]);
            c.turn = this.turn;
            c.castlingRights = { ...this.castlingRights };
            c.enPassantSquare = this.enPassantSquare ? { ...this.enPassantSquare } : null;
            c.halfMoveClock = this.halfMoveClock;
            c.fullMoveNumber = this.fullMoveNumber;
            c.moveHistory = [];
            return c;
        }

        getPiece(r, c) {
            if (r < 0 || r > 7 || c < 0 || c > 7) return undefined;
            return this.board[r][c];
        }

        isInBounds(r, c) { return r >= 0 && r <= 7 && c >= 0 && c <= 7; }

        findKing(color) {
            const k = color + 'K';
            for (let r = 0; r < 8; r++)
                for (let c = 0; c < 8; c++)
                    if (this.board[r][c] === k) return { row: r, col: c };
            return null;
        }

        makeMove(move) {
            const state = {
                board: this.board.map(r => [...r]),
                turn: this.turn,
                castlingRights: { ...this.castlingRights },
                enPassantSquare: this.enPassantSquare ? { ...this.enPassantSquare } : null,
                halfMoveClock: this.halfMoveClock,
                fullMoveNumber: this.fullMoveNumber,
            };
            this.moveHistory.push({ move: JSON.parse(JSON.stringify(move)), state });

            const piece = this.board[move.from.row][move.from.col];
            const captured = this.board[move.to.row][move.to.col];

            this.board[move.to.row][move.to.col] = piece;
            this.board[move.from.row][move.from.col] = null;

            if (move.promotion) {
                this.board[move.to.row][move.to.col] = this.turn + move.promotion;
            }
            if (move.enPassant) {
                this.board[move.from.row][move.to.col] = null;
            }
            if (move.castling) {
                const row = move.from.row;
                if (move.castling === 'K') {
                    this.board[row][5] = this.board[row][7];
                    this.board[row][7] = null;
                } else {
                    this.board[row][3] = this.board[row][0];
                    this.board[row][0] = null;
                }
            }

            // En passant square
            if (piece && piece[1] === 'P' && Math.abs(move.to.row - move.from.row) === 2) {
                this.enPassantSquare = { row: (move.from.row + move.to.row) / 2, col: move.from.col };
            } else {
                this.enPassantSquare = null;
            }

            // Castling rights
            if (piece === 'wK') { this.castlingRights.wK = false; this.castlingRights.wQ = false; }
            if (piece === 'bK') { this.castlingRights.bK = false; this.castlingRights.bQ = false; }
            if (piece === 'wR' && move.from.row === 7 && move.from.col === 7) this.castlingRights.wK = false;
            if (piece === 'wR' && move.from.row === 7 && move.from.col === 0) this.castlingRights.wQ = false;
            if (piece === 'bR' && move.from.row === 0 && move.from.col === 7) this.castlingRights.bK = false;
            if (piece === 'bR' && move.from.row === 0 && move.from.col === 0) this.castlingRights.bQ = false;
            if (move.to.row === 0 && move.to.col === 7) this.castlingRights.bK = false;
            if (move.to.row === 0 && move.to.col === 0) this.castlingRights.bQ = false;
            if (move.to.row === 7 && move.to.col === 7) this.castlingRights.wK = false;
            if (move.to.row === 7 && move.to.col === 0) this.castlingRights.wQ = false;

            if (piece && (piece[1] === 'P' || captured)) this.halfMoveClock = 0;
            else this.halfMoveClock++;
            if (this.turn === 'b') this.fullMoveNumber++;

            this.turn = this.turn === 'w' ? 'b' : 'w';
            return { piece, captured, move };
        }

        undoMove() {
            if (this.moveHistory.length === 0) return null;
            const { move, state } = this.moveHistory.pop();
            this.board = state.board;
            this.turn = state.turn;
            this.castlingRights = state.castlingRights;
            this.enPassantSquare = state.enPassantSquare;
            this.halfMoveClock = state.halfMoveClock;
            this.fullMoveNumber = state.fullMoveNumber;
            return move;
        }

        toAlgebraic(row, col) {
            return String.fromCharCode(97 + col) + (8 - row);
        }

        toFEN() {
            let fen = '';
            for (let r = 0; r < 8; r++) {
                let empty = 0;
                for (let c = 0; c < 8; c++) {
                    const p = this.board[r][c];
                    if (!p) { empty++; continue; }
                    if (empty > 0) { fen += empty; empty = 0; }
                    const ch = p[1];
                    fen += p[0] === 'w' ? ch : ch.toLowerCase();
                }
                if (empty > 0) fen += empty;
                if (r < 7) fen += '/';
            }
            fen += ' ' + this.turn;
            let castling = '';
            if (this.castlingRights.wK) castling += 'K';
            if (this.castlingRights.wQ) castling += 'Q';
            if (this.castlingRights.bK) castling += 'k';
            if (this.castlingRights.bQ) castling += 'q';
            fen += ' ' + (castling || '-');
            if (this.enPassantSquare) {
                fen += ' ' + this.toAlgebraic(this.enPassantSquare.row, this.enPassantSquare.col);
            } else {
                fen += ' -';
            }
            fen += ' ' + this.halfMoveClock;
            fen += ' ' + this.fullMoveNumber;
            return fen;
        }
    }

    window.ChessEngine.Board = ChessBoard;
})();
