/* engine/evaluator.js — Move classification engine
   Uses the existing ChessAI to score positions before/after a move
   and classify moves as: excellent, best, good, inaccuracy, mistake, blunder
*/
(function () {
    window.ChessEngine = window.ChessEngine || {};

    const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

    /**
     * Quick static evaluator (no search — instant)
     * Returns centipawn score from White's perspective.
     */
    function staticEval(board) {
        const pst = {
            P: [[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
            N: [[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
            B: [[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,10,10,10,10,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
            R: [[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
            Q: [[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
            K: [[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]
        };
        let score = 0;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = board.getPiece(r, c);
                if (!p) continue;
                const color = p[0], type = p[1];
                const val = PIECE_VALUES[type] || 0;
                const pstRow = color === 'w' ? r : 7 - r;
                const pstVal = pst[type] ? pst[type][pstRow][c] : 0;
                score += (color === 'w' ? 1 : -1) * (val + pstVal);
            }
        }
        return score;
    }

    /**
     * Search to given depth using minimax + alpha-beta.
     * Returns the best score achievable from this position.
     */
    function searchScore(board, depth, alpha, beta, isMax) {
        if (depth === 0) return staticEval(board);
        const gen = new window.ChessEngine.MoveGenerator(board);
        const moves = gen.generateLegalMoves();
        if (moves.length === 0) {
            if (gen.isInCheck()) return isMax ? -99000 : 99000;
            return 0; // stalemate
        }
        if (isMax) {
            let best = -Infinity;
            for (const m of moves) {
                const cl = board.clone(); cl.makeMove(m);
                best = Math.max(best, searchScore(cl, depth - 1, alpha, beta, false));
                alpha = Math.max(alpha, best);
                if (beta <= alpha) break;
            }
            return best;
        } else {
            let best = Infinity;
            for (const m of moves) {
                const cl = board.clone(); cl.makeMove(m);
                best = Math.min(best, searchScore(cl, depth - 1, alpha, beta, true));
                beta = Math.min(beta, best);
                if (beta <= alpha) break;
            }
            return best;
        }
    }

    /**
     * Get best move + its score from the given position.
     * depth: search depth (3 is fast enough for classification)
     */
    function getBestMoveAndScore(board, depth) {
        const gen = new window.ChessEngine.MoveGenerator(board);
        const moves = gen.generateLegalMoves();
        if (!moves.length) return { move: null, score: 0 };

        const isMax = board.turn === 'w';
        let bestMove = moves[0];
        let bestScore = isMax ? -Infinity : Infinity;

        for (const m of moves) {
            const cl = board.clone(); cl.makeMove(m);
            const s = searchScore(cl, depth - 1, -Infinity, Infinity, !isMax);
            if (isMax ? s > bestScore : s < bestScore) {
                bestScore = s; bestMove = m;
            }
        }
        return { move: bestMove, score: isMax ? bestScore : -bestScore };
    }

    /**
     * Classify a move that was played on boardBefore.
     * Returns { classification, delta, label, emoji, bestMove }
     *
     * classification: 'excellent' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
     * delta: centipawn loss compared to best move (positive = worse)
     * bestMove: the "engine best" move object (for teach mode highlighting)
     */
    function classifyMove(boardBefore, moveMade, depth) {
        depth = depth || 3;

        // Eval best available move before the move was made
        const { move: bestMove, score: bestScore } = getBestMoveAndScore(boardBefore, depth);

        // Eval the actual move played
        const boardAfterActual = boardBefore.clone();
        boardAfterActual.makeMove(moveMade);
        // Score from mover's perspective after played move
        const actualScore = -searchScore(boardAfterActual, depth - 1, -Infinity, Infinity, boardBefore.turn !== 'w');

        const delta = bestScore - actualScore; // positive = played worse than best

        let classification, label, emoji;
        if (delta < 0) {
            classification = 'excellent'; label = 'Excellent'; emoji = 'BRILLIANT';
        } else if (delta < 20) {
            classification = 'best';        label = 'Best';       emoji = 'BEST';
        } else if (delta < 80) {
            classification = 'good';        label = 'Good';       emoji = 'GOOD';
        } else if (delta < 200) {
            classification = 'inaccuracy';  label = 'Inaccuracy'; emoji = '?!';
        } else if (delta < 400) {
            classification = 'mistake';     label = 'Mistake';    emoji = '?';
        } else {
            classification = 'blunder';     label = 'Blunder';    emoji = '??';
        }

        return { classification, delta, label, emoji, bestMove };
    }

    /**
     * Get the best move for the current position (for Teach Mode).
     * Uses depth 3; fast enough for interactive hints.
     */
    function getBestMove(board, depth) {
        return getBestMoveAndScore(board, depth || 3).move;
    }

    /**
     * Calculate material difference on board.
     * Returns { white: number, black: number } (positive = advantage)
     */
    function materialDiff(capturedByWhite, capturedByBlack) {
        const val = { P:1, N:3, B:3, R:5, Q:9, K:0 };
        const wScore = (capturedByWhite || []).reduce((s, p) => s + (val[p[1]] || 0), 0);
        const bScore = (capturedByBlack || []).reduce((s, p) => s + (val[p[1]] || 0), 0);
        return { white: wScore - bScore, black: bScore - wScore };
    }

    // Expose
    window.ChessEngine.Evaluator = { classifyMove, getBestMove, materialDiff, staticEval };
})();
