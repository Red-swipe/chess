(function () {
    window.ChessEngine = window.ChessEngine || {};
    const MoveGenerator = window.ChessEngine.MoveGenerator;

    class ChessAI {
        constructor(difficulty, customElo) {
            this.difficulty  = difficulty || 'medium';
            this.customElo   = customElo  || 1200;
            this.pieceVal    = { P:100, N:320, B:330, R:500, Q:900, K:20000 };
            this.pst = {
                P: [[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
                N: [[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
                B: [[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,10,10,10,10,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
                R: [[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
                Q: [[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
                K: [[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]
            };
        }

        getBestMove(board) {
            const gen   = new MoveGenerator(board);
            const moves = gen.generateLegalMoves();
            if (moves.length === 0) return null;

            switch (this.difficulty) {
                case 'easy':   return moves[Math.floor(Math.random() * moves.length)];
                case 'medium': return this.search(board, moves, 2);
                case 'hard':   return this.search(board, moves, 4);
                case 'custom': return this._getBestMoveForElo(board, moves, this.customElo);
                default:       return moves[0];
            }
        }

        _getBestMoveForElo(board, moves, elo) {
            // Map ELO → search depth
            let depth;
            if      (elo < 400)  depth = 1;
            else if (elo < 900)  depth = 2;
            else if (elo < 1600) depth = 3;
            else if (elo < 2200) depth = 4;
            else                 depth = 5;

            // Add randomness inversely proportional to ELO
            const noisePct = Math.max(0, (1400 - elo) / 1400);
            if (Math.random() < noisePct * 0.65) {
                // Sort moves by quick static eval, pick from a random pool
                const Eval = window.ChessEngine.Evaluator;
                const sorted = moves.slice().sort((a, b) => {
                    const ca = board.clone(); ca.makeMove(a);
                    const cb = board.clone(); cb.makeMove(b);
                    const ea = Eval ? Eval.staticEval(ca) : 0;
                    const eb = Eval ? Eval.staticEval(cb) : 0;
                    return board.turn === 'w' ? eb - ea : ea - eb;
                });
                const pool = Math.max(1, Math.floor(sorted.length * (0.3 + noisePct * 0.5)));
                return sorted[Math.floor(Math.random() * pool)];
            }

            return this.search(board, moves, depth);
        }

        search(board, moves, depth) {
            let bestMove = moves[0], bestScore = -Infinity;
            const isMax  = board.turn === 'w';
            for (const m of moves) {
                const cl = board.clone(); cl.makeMove(m);
                const s  = this.minimax(cl, depth - 1, -Infinity, Infinity, !isMax);
                const adj = isMax ? s : -s;
                if (adj > bestScore) { bestScore = adj; bestMove = m; }
            }
            return bestMove;
        }

        minimax(board, depth, alpha, beta, isMax) {
            if (depth === 0) return this.evaluate(board);
            const gen   = new MoveGenerator(board);
            const moves = gen.generateLegalMoves();
            if (moves.length === 0) {
                if (gen.isInCheck()) return isMax ? -99999 + (4 - depth) : 99999 - (4 - depth);
                return 0;
            }
            if (isMax) {
                let max = -Infinity;
                for (const m of moves) {
                    const cl = board.clone(); cl.makeMove(m);
                    max   = Math.max(max, this.minimax(cl, depth - 1, alpha, beta, false));
                    alpha = Math.max(alpha, max);
                    if (beta <= alpha) break;
                }
                return max;
            } else {
                let min = Infinity;
                for (const m of moves) {
                    const cl = board.clone(); cl.makeMove(m);
                    min  = Math.min(min, this.minimax(cl, depth - 1, alpha, beta, true));
                    beta = Math.min(beta, min);
                    if (beta <= alpha) break;
                }
                return min;
            }
        }

        evaluate(board) {
            let score = 0;
            for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                    const p = board.getPiece(r, c);
                    if (!p) continue;
                    const color  = p[0], type = p[1];
                    const val    = this.pieceVal[type];
                    const pstRow = color === 'w' ? r : 7 - r;
                    const pstVal = this.pst[type] ? this.pst[type][pstRow][c] : 0;
                    score += (color === 'w' ? 1 : -1) * (val + pstVal);
                }
            }
            return score;
        }
    }

    window.ChessEngine.AI = ChessAI;
})();
