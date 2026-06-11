(function () {
    const ChessBoard = window.ChessEngine.Board;
    window.ChessEngine = window.ChessEngine || {};

    class MoveGenerator {
        constructor(board) { this.board = board; }

        generateLegalMoves() {
            return this.generatePseudoLegalMoves().filter(m => this.isLegalMove(m));
        }

        isLegalMove(move) {
            const clone = this.board.clone();
            clone.makeMove(move);
            const kingColor = clone.turn === 'w' ? 'b' : 'w';
            return !this.isKingInCheck(clone, kingColor);
        }

        isKingInCheck(boardState, color) {
            const kp = boardState.findKing(color);
            if (!kp) return false;
            const enemy = color === 'w' ? 'b' : 'w';
            return this.isSquareAttacked(boardState, kp.row, kp.col, enemy);
        }

        isSquareAttacked(bs, row, col, byColor) {
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const p = bs.getPiece(r, c);
                    if (!p || p[0] !== byColor) continue;
                    if (this.canAttack(bs, r, c, p[1], byColor, row, col)) return true;
                }
            }
            return false;
        }

        canAttack(bs, fr, fc, type, color, tr, tc) {
            const dr = tr - fr, dc = tc - fc;
            switch (type) {
                case 'P': {
                    const dir = color === 'w' ? -1 : 1;
                    return dr === dir && Math.abs(dc) === 1;
                }
                case 'N':
                    return (Math.abs(dr) === 2 && Math.abs(dc) === 1) ||
                           (Math.abs(dr) === 1 && Math.abs(dc) === 2);
                case 'B': return this.diagClear(bs, fr, fc, tr, tc);
                case 'R': return this.straightClear(bs, fr, fc, tr, tc);
                case 'Q': return this.diagClear(bs, fr, fc, tr, tc) || this.straightClear(bs, fr, fc, tr, tc);
                case 'K': return Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && (dr !== 0 || dc !== 0);
            }
            return false;
        }

        diagClear(bs, fr, fc, tr, tc) {
            const dr = tr - fr, dc = tc - fc;
            if (Math.abs(dr) !== Math.abs(dc) || dr === 0) return false;
            const sr = dr > 0 ? 1 : -1, sc = dc > 0 ? 1 : -1;
            let r = fr + sr, c = fc + sc;
            while (r !== tr || c !== tc) { if (bs.getPiece(r, c)) return false; r += sr; c += sc; }
            return true;
        }

        straightClear(bs, fr, fc, tr, tc) {
            const dr = tr - fr, dc = tc - fc;
            if (dr !== 0 && dc !== 0) return false;
            if (dr === 0 && dc === 0) return false;
            const sr = dr === 0 ? 0 : (dr > 0 ? 1 : -1);
            const sc = dc === 0 ? 0 : (dc > 0 ? 1 : -1);
            let r = fr + sr, c = fc + sc;
            while (r !== tr || c !== tc) { if (bs.getPiece(r, c)) return false; r += sr; c += sc; }
            return true;
        }

        generatePseudoLegalMoves() {
            const moves = [];
            const color = this.board.turn;
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const p = this.board.getPiece(r, c);
                    if (!p || p[0] !== color) continue;
                    switch (p[1]) {
                        case 'P': this.pawnMoves(r, c, color, moves); break;
                        case 'N': this.knightMoves(r, c, color, moves); break;
                        case 'B': this.slidingMoves(r, c, color, [[-1,-1],[-1,1],[1,-1],[1,1]], moves); break;
                        case 'R': this.slidingMoves(r, c, color, [[-1,0],[1,0],[0,-1],[0,1]], moves); break;
                        case 'Q': this.slidingMoves(r, c, color, [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]], moves); break;
                        case 'K': this.kingMoves(r, c, color, moves); break;
                    }
                }
            }
            return moves;
        }

        pawnMoves(row, col, color, moves) {
            const dir = color === 'w' ? -1 : 1;
            const startRow = color === 'w' ? 6 : 1;
            const promoRow = color === 'w' ? 0 : 7;
            const r1 = row + dir;

            if (this.board.isInBounds(r1, col) && !this.board.getPiece(r1, col)) {
                if (r1 === promoRow) {
                    for (const pr of ['Q','R','B','N']) moves.push({ from:{row,col}, to:{row:r1,col}, promotion:pr });
                } else {
                    moves.push({ from:{row,col}, to:{row:r1,col} });
                    if (row === startRow) {
                        const r2 = row + 2 * dir;
                        if (!this.board.getPiece(r2, col)) moves.push({ from:{row,col}, to:{row:r2,col} });
                    }
                }
            }
            for (const dc of [-1, 1]) {
                const nc = col + dc;
                if (!this.board.isInBounds(r1, nc)) continue;
                const target = this.board.getPiece(r1, nc);
                if (target && target[0] !== color) {
                    if (r1 === promoRow) {
                        for (const pr of ['Q','R','B','N']) moves.push({ from:{row,col}, to:{row:r1,col:nc}, captured:target, promotion:pr });
                    } else {
                        moves.push({ from:{row,col}, to:{row:r1,col:nc}, captured:target });
                    }
                }
                if (this.board.enPassantSquare && this.board.enPassantSquare.row === r1 && this.board.enPassantSquare.col === nc) {
                    moves.push({ from:{row,col}, to:{row:r1,col:nc}, enPassant:true, captured:(color==='w'?'b':'w')+'P' });
                }
            }
        }

        slidingMoves(row, col, color, dirs, moves) {
            for (const [dr, dc] of dirs) {
                let r = row + dr, c = col + dc;
                while (this.board.isInBounds(r, c)) {
                    const t = this.board.getPiece(r, c);
                    if (!t) { moves.push({ from:{row,col}, to:{row:r,col:c} }); }
                    else { if (t[0] !== color) moves.push({ from:{row,col}, to:{row:r,col:c}, captured:t }); break; }
                    r += dr; c += dc;
                }
            }
        }

        knightMoves(row, col, color, moves) {
            for (const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
                const r = row+dr, c = col+dc;
                if (!this.board.isInBounds(r, c)) continue;
                const t = this.board.getPiece(r, c);
                if (!t || t[0] !== color) moves.push({ from:{row,col}, to:{row:r,col:c}, captured:t||undefined });
            }
        }

        kingMoves(row, col, color, moves) {
            for (const [dr,dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
                const r = row+dr, c = col+dc;
                if (!this.board.isInBounds(r, c)) continue;
                const t = this.board.getPiece(r, c);
                if (!t || t[0] !== color) moves.push({ from:{row,col}, to:{row:r,col:c}, captured:t||undefined });
            }
            const kRow = color === 'w' ? 7 : 0;
            if (row !== kRow || col !== 4) return;
            const enemy = color === 'w' ? 'b' : 'w';
            // Kingside
            if (this.board.castlingRights[color+'K'] &&
                !this.board.getPiece(kRow,5) && !this.board.getPiece(kRow,6) &&
                !this.isKingInCheck(this.board, color) &&
                !this.isSquareAttacked(this.board, kRow, 5, enemy) &&
                !this.isSquareAttacked(this.board, kRow, 6, enemy)) {
                moves.push({ from:{row,col}, to:{row:kRow,col:6}, castling:'K' });
            }
            // Queenside
            if (this.board.castlingRights[color+'Q'] &&
                !this.board.getPiece(kRow,3) && !this.board.getPiece(kRow,2) && !this.board.getPiece(kRow,1) &&
                !this.isKingInCheck(this.board, color) &&
                !this.isSquareAttacked(this.board, kRow, 3, enemy) &&
                !this.isSquareAttacked(this.board, kRow, 2, enemy)) {
                moves.push({ from:{row,col}, to:{row:kRow,col:2}, castling:'Q' });
            }
        }

        isInCheck() { return this.isKingInCheck(this.board, this.board.turn); }
        isCheckmate() { return this.isInCheck() && this.generateLegalMoves().length === 0; }
        isStalemate() { return !this.isInCheck() && this.generateLegalMoves().length === 0; }

        getMoveNotation(move) {
            const piece = this.board.getPiece(move.from.row, move.from.col);
            if (!piece) return '';
            const type = piece[1];
            if (move.castling === 'K') return 'O-O';
            if (move.castling === 'Q') return 'O-O-O';
            let n = '';
            if (type !== 'P') {
                n += type;
                const all = this.generateLegalMoves();
                const amb = all.filter(m => {
                    const p2 = this.board.getPiece(m.from.row, m.from.col);
                    return p2 && p2[1] === type && m.to.row === move.to.row && m.to.col === move.to.col &&
                           (m.from.row !== move.from.row || m.from.col !== move.from.col);
                });
                if (amb.length > 0) {
                    if (amb.every(m => m.from.col !== move.from.col)) n += String.fromCharCode(97+move.from.col);
                    else if (amb.every(m => m.from.row !== move.from.row)) n += (8-move.from.row);
                    else n += String.fromCharCode(97+move.from.col) + (8-move.from.row);
                }
            }
            if (move.captured || move.enPassant) {
                if (type === 'P') n += String.fromCharCode(97+move.from.col);
                n += 'x';
            }
            n += this.board.toAlgebraic(move.to.row, move.to.col);
            if (move.promotion) n += '=' + move.promotion;
            const clone = this.board.clone();
            clone.makeMove(move);
            const gen2 = new MoveGenerator(clone);
            if (gen2.isCheckmate()) n += '#';
            else if (gen2.isInCheck()) n += '+';
            return n;
        }
    }

    window.ChessEngine.MoveGenerator = MoveGenerator;
})();
